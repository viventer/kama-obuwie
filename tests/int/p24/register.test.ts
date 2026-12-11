import {
  afterAll,
  afterEach,
  beforeEach,
  describe,
  expect,
  it,
  vi,
} from "vitest";
import { buildOrder } from "../../fixtures/order";
import { seedOrder } from "../../fixtures/seed";
import { postP24Register } from "../../drivers/p24";
import { readOrder } from "../../drivers/orders";
import { expectClientRefusal, isolateTests } from "../orders/_fixtures";

isolateTests();

// Resend reads RESEND_BASE_URL when its module loads, so the stand-in has to run before the app is imported.
const fake = await vi.hoisted(async () => {
  const { startP24Fake } = await import("../../drivers/p24Fake");
  return startP24Fake();
});

afterAll(() => fake.close());
beforeEach(() => fake.reset());
afterEach(() => vi.restoreAllMocks());

const P24_ORDER_ID = 424242;

async function seedUnpaidP24(): Promise<{ id: string; sessionId: string }> {
  const order = buildOrder("P24");
  const sessionId = order.P24Transactions?.[0]?.sessionId;
  if (!sessionId)
    throw new Error(
      "precondition: P24 fixture without an INITIATED transaction",
    );
  return { id: await seedOrder(order), sessionId };
}

/** Holds /transaction/register open, so a test can change the order while P24 "answers". */
function holdRegister(): () => void {
  let release = () => {};
  fake.registerGate = new Promise<void>((resolve) => {
    release = resolve;
  });
  return release;
}

describe("P24 payment registration", () => {
  it("rejects a cash-on-delivery order and a P24 order that is not awaiting payment, without calling P24", async () => {
    const cod = await seedOrder(buildOrder("COD"));
    const cancelled = await seedOrder(
      buildOrder("P24", { fulfillment: { status: "CANCELLED" } }),
    );
    const sessionsBefore =
      (await readOrder(cancelled))?.P24SessionIds?.length ?? 0;

    const codResult = await postP24Register({ orderId: cod });
    const cancelledResult = await postP24Register({ orderId: cancelled });

    await expectClientRefusal(codResult);
    await expectClientRefusal(cancelledResult);
    expect((await readOrder(cod))?.P24Transactions ?? []).toEqual([]);
    const after = await readOrder(cancelled);
    expect(after?.P24SessionIds?.length ?? 0).toBe(sessionsBefore);
    expect(after?.fulfillment?.status).toBe("CANCELLED");
    expect(fake.calls.register + fake.calls.lookup).toBe(0);
  });

  it("keeps both sessions of parallel registrations, ignores a failed lookup, and drops a session when the order was cancelled meanwhile", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    const { id, sessionId } = await seedUnpaidP24();
    fake.mode.lookup = "down";
    const release = holdRegister();

    const parallel = Promise.all([
      postP24Register({ orderId: id }),
      postP24Register({ orderId: id }),
    ]);
    await vi.waitFor(() => expect(fake.calls.register).toBe(2));
    release();
    const results = await parallel;

    expect(results.map((r) => r.status)).toEqual([200, 200]);
    const stored = await readOrder(id);
    expect(stored?.P24SessionIds).toHaveLength(3);
    expect(stored?.P24SessionIds).toContain(sessionId);
    expect(stored?.P24Transactions).toHaveLength(3);
    expect(fake.calls.lookup).toBe(2);

    const racing = await seedUnpaidP24();
    fake.calls.register = 0;
    const releaseRacing = holdRegister();
    const pending = postP24Register({ orderId: racing.id });
    await vi.waitFor(() => expect(fake.calls.register).toBe(1));
    const { adminDB } = await import("@/firebase/firebaseAdmin");
    await adminDB
      .collection("orders")
      .doc(racing.id)
      .update({ fulfillment: { status: "CANCELLED" } });
    releaseRacing();

    await expectClientRefusal(await pending);
    const racingStored = await readOrder(racing.id);
    expect(racingStored?.P24SessionIds).toEqual([racing.sessionId]);
    expect(racingStored?.fulfillment?.status).toBe("CANCELLED");
  });

  it("records an earlier session that was already paid at P24 and answers 409 instead of opening a second payment", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    const verified = await seedUnpaidP24();
    fake.sessions.set(verified.sessionId, {
      status: 2,
      amount: 19900,
      orderId: P24_ORDER_ID,
    });
    const advance = await seedUnpaidP24();
    fake.sessions.set(advance.sessionId, {
      status: 1,
      amount: 19900,
      orderId: P24_ORDER_ID,
    });

    const verifiedResult = await postP24Register({ orderId: verified.id });
    const advanceResult = await postP24Register({ orderId: advance.id });
    const replay = await postP24Register({ orderId: verified.id });

    expect([
      verifiedResult.status,
      advanceResult.status,
      replay.status,
    ]).toEqual([409, 409, 409]);
    expect(fake.calls.register).toBe(0);
    expect(fake.calls.verify).toBe(1);
    for (const { id, sessionId } of [verified, advance]) {
      const stored = await readOrder(id);
      expect(stored?.fulfillment?.status).toBe("NEW");
      expect(stored?.P24Transactions).toEqual([
        expect.objectContaining({ sessionId, status: "COMPLETED" }),
      ]);
    }
    expect(fake.calls.emails).toBe(2);
  });
});
