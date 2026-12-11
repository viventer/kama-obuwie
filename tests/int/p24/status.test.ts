import {
  afterAll,
  afterEach,
  beforeEach,
  describe,
  expect,
  it,
  vi,
} from "vitest";
import {
  computeP24Sign,
  p24NotificationSignParams,
} from "@/integrations/p24/sign";
import { salesDayFromCreatedAt } from "@/modules/stats/sales";
import { readOrder } from "../../drivers/orders";
import {
  notificationSign,
  type P24Notification,
  postP24Status,
  postP24StatusWatchingVerify,
} from "../../drivers/p24";
import { readDtcSalesDay } from "../../drivers/stats";
import { buildOrder } from "../../fixtures/order";
import { seedOrder } from "../../fixtures/seed";
import { isolateTests } from "../orders/_fixtures";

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

async function seedInitiatedP24(): Promise<{
  id: string;
  sessionId: string;
  amount: number;
}> {
  const order = buildOrder("P24");
  const sessionId = order.P24Transactions?.[0]?.sessionId;
  const amount = order.P24Transactions?.[0]?.amount;
  if (!sessionId || amount == null)
    throw new Error(
      "precondition: P24 fixture without an INITIATED transaction",
    );
  const id = await seedOrder(order);
  return { id, sessionId, amount };
}

function notificationFields(sessionId: string, amount: number) {
  return {
    merchantId: 1,
    posId: 1,
    sessionId,
    amount,
    originAmount: amount,
    currency: "PLN",
    orderId: P24_ORDER_ID,
    methodId: 1,
    statement: "test",
  };
}

function notification(
  sessionId: string,
  amount: number,
  sign?: string,
): P24Notification {
  const fields = notificationFields(sessionId, amount);
  return { ...fields, sign: sign ?? notificationSign(fields) };
}

async function transactionOf(orderId: string, sessionId: string) {
  const stored = await readOrder(orderId);
  const tx = stored?.P24Transactions?.find(
    (item) => item.sessionId === sessionId,
  );
  if (!tx)
    throw new Error("precondition: no transaction after the notification");
  return tx;
}

function loggedText(spy: { mock: { calls: unknown[][] } }): string {
  return spy.mock.calls.map((args) => args.map(String).join(" ")).join("\n");
}

describe("P24 status notification", () => {
  it("rejects bad signatures, wrong amounts and malformed bodies with 400, never calls P24 and logs only the reason", async () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    const { id, sessionId, amount } = await seedInitiatedP24();

    const forged = await postP24StatusWatchingVerify(
      notification(sessionId, amount, "forged-sign-value"),
    );
    const wrongAmount = await postP24StatusWatchingVerify(
      notification(sessionId, amount - 100),
    );
    const malformed = await postP24StatusWatchingVerify({
      ...notification(sessionId, amount),
      sign: 12345,
    } as unknown as P24Notification);

    expect(
      [forged, wrongAmount, malformed].map((r) => r.result.status),
    ).toEqual([400, 400, 400]);
    expect([forged, wrongAmount, malformed].map((r) => r.verifyCalls)).toEqual([
      0, 0, 0,
    ]);
    expect(fake.calls.verify).toBe(0);
    expect((await transactionOf(id, sessionId)).status).toBe("INITIATED");

    const logged = loggedText(warn);
    expect(logged).toContain("bad signature");
    expect(logged).toContain("does not match the order");
    expect(logged).toContain("invalid fields: sign");
    expect(logged).toContain(sessionId);
    expect(logged).not.toContain("forged-sign-value");
    expect(logged).not.toContain("jan@test.local");
  });

  it("answers 503 and keeps the order unpaid whenever the payment cannot be confirmed", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    const { id, sessionId, amount } = await seedInitiatedP24();
    const body = notification(sessionId, amount);
    const statuses: number[] = [];

    // P24_CRC missing: a notification signed with an empty key must not be accepted,
    // even though P24 would report this session as paid.
    fake.sessions.set(sessionId, { status: 2, amount, orderId: P24_ORDER_ID });
    const crc = process.env.P24_CRC;
    delete process.env.P24_CRC;
    try {
      const emptyKeySign = computeP24Sign(
        p24NotificationSignParams(notificationFields(sessionId, amount), ""),
      );
      statuses.push(
        (await postP24Status(notification(sessionId, amount, emptyKeySign)))
          .status,
      );
    } finally {
      process.env.P24_CRC = crc;
    }

    // P24 unreachable for verify and lookup, then verify answers an unexpected body, then verify
    // fails while the lookup says the customer has not paid.
    fake.mode.verify = "down";
    fake.mode.lookup = "down";
    statuses.push((await postP24Status(body)).status);
    fake.mode.verify = "unexpected";
    statuses.push((await postP24Status(body)).status);
    fake.mode.verify = "down";
    fake.mode.lookup = "ok";
    fake.sessions.set(sessionId, { status: 0, amount, orderId: P24_ORDER_ID });
    statuses.push((await postP24Status(body)).status);

    // An unexpected internal failure (an order document that cannot be read) is not a 200 either.
    const broken = await seedInitiatedP24();
    const { adminDB } = await import("@/server/firebase");
    await adminDB.collection("orders").doc(broken.id).update({ summary: null });
    statuses.push(
      (await postP24Status(notification(broken.sessionId, broken.amount)))
        .status,
    );

    expect(statuses).toEqual([503, 503, 503, 503, 503]);
    expect(fake.calls.verify).toBe(3);
    expect((await transactionOf(id, sessionId)).status).toBe("INITIATED");
    expect((await readOrder(id))?.fulfillment?.status).toBe("UNPAID");
    expect((await transactionOf(broken.id, broken.sessionId)).status).toBe(
      "INITIATED",
    );
  });

  it("completes the payment once: parallel and repeated notifications change nothing more, send one e-mail and count one sale", async () => {
    const { id, sessionId, amount } = await seedInitiatedP24();
    const body = notification(sessionId, amount);

    const parallel = await Promise.all([
      postP24Status(body),
      postP24Status(body),
    ]);
    const afterParallel = await readOrder(id);
    const repeated = await postP24Status(body);
    const afterRepeat = await readOrder(id);

    expect(parallel.map((result) => result.status)).toEqual([200, 200]);
    expect(repeated.status).toBe(200);
    expect(afterParallel?.fulfillment?.status).toBe("NEW");
    expect(afterParallel?.P24Transactions).toEqual([
      expect.objectContaining({
        sessionId,
        status: "COMPLETED",
        isRedundant: false,
      }),
    ]);
    expect(afterRepeat).toEqual(afterParallel);
    expect(fake.calls.emails).toBe(1);

    const day = salesDayFromCreatedAt(afterParallel?.createdAt ?? "");
    expect(afterParallel?.stats?.counted).toBe(true);
    expect((await readDtcSalesDay(day ?? ""))?.orders).toBe(1);
  });

  it("records a payment whose verify result was lost, on the retry, with one e-mail", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    const { id, sessionId, amount } = await seedInitiatedP24();
    const body = notification(sessionId, amount);

    // P24 verifies, but the answer never arrives and the lookup is down too: 503, nothing recorded.
    fake.mode.verify = "lost";
    fake.mode.lookup = "down";
    fake.sessions.set(sessionId, { status: 1, amount, orderId: P24_ORDER_ID });
    const first = await postP24Status(body);
    expect(first.status).toBe(503);
    expect((await transactionOf(id, sessionId)).status).toBe("INITIATED");

    // The retry: P24 refuses a second verify, but the lookup shows the payment.
    fake.mode.verify = "reject";
    fake.mode.lookup = "ok";
    const retry = await postP24Status(body);
    const replay = await postP24Status(body);

    expect([retry.status, replay.status]).toEqual([200, 200]);
    expect((await readOrder(id))?.fulfillment?.status).toBe("NEW");
    expect(await transactionOf(id, sessionId)).toMatchObject({
      status: "COMPLETED",
      isRedundant: false,
    });
    expect(fake.calls.emails).toBe(1);
  });

  it("still answers 200 and completes the order when the confirmation e-mail fails", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    fake.mode.emails = "down";
    const { id, sessionId, amount } = await seedInitiatedP24();

    const result = await postP24Status(notification(sessionId, amount));

    expect(result.status).toBe(200);
    expect(fake.calls.emails).toBeGreaterThan(0);
    expect((await readOrder(id))?.fulfillment?.status).toBe("NEW");
    expect((await transactionOf(id, sessionId)).status).toBe("COMPLETED");
  });

  it("never revives a cancelled order and flags a redundant second payment, logging order and session ids", async () => {
    const error = vi.spyOn(console, "error").mockImplementation(() => {});

    const cancelled = buildOrder("P24", {
      fulfillment: { status: "CANCELLED" },
    });
    const cancelledSession = cancelled.P24Transactions?.[0]?.sessionId ?? "";
    const cancelledId = await seedOrder(cancelled);
    expect(
      (await postP24Status(notification(cancelledSession, 19900))).status,
    ).toBe(200);

    const paid = buildOrder("P24");
    const firstSession = paid.P24Transactions?.[0]?.sessionId ?? "";
    const secondSession = `${firstSession}-again`;
    const paidId = await seedOrder({
      ...paid,
      P24Transactions: [
        {
          sessionId: firstSession,
          amount: 19900,
          status: "COMPLETED",
          isRedundant: false,
        },
        { sessionId: secondSession, amount: 19900, status: "INITIATED" },
      ],
      P24SessionIds: [firstSession, secondSession],
      fulfillment: { status: "NEW" },
    });
    expect(
      (await postP24Status(notification(secondSession, 19900))).status,
    ).toBe(200);

    expect((await readOrder(cancelledId))?.fulfillment?.status).toBe(
      "CANCELLED",
    );
    expect(await transactionOf(cancelledId, cancelledSession)).toMatchObject({
      status: "COMPLETED",
    });
    expect(await transactionOf(paidId, secondSession)).toMatchObject({
      status: "COMPLETED",
      isRedundant: true,
    });
    // Only the shop gets an e-mail, never the customer.
    expect(fake.subjects).toEqual([
      expect.stringContaining("Wpłata do wyjaśnienia"),
      expect.stringContaining("Wpłata do wyjaśnienia"),
    ]);

    const unapplied = loggedText(error)
      .split("\n")
      .filter((line) => line.includes("P24 PAYMENT NOT APPLIED"));
    expect(unapplied).toHaveLength(2);
    expect(unapplied[0]).toContain(
      `order ${cancelledId}, session ${cancelledSession}`,
    );
    expect(unapplied[1]).toContain(`order ${paidId}, session ${secondSession}`);
  });

  it("tells the shop once about a payment to return, and a failed e-mail does not change the answer", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    vi.spyOn(console, "warn").mockImplementation(() => {});
    const order = buildOrder("P24", { fulfillment: { status: "CANCELLED" } });
    const session = order.P24Transactions?.[0]?.sessionId ?? "";
    const id = await seedOrder(order);
    const applied = notification(session, 19900);

    const first = await postP24Status(applied);
    const replay = await postP24Status(applied);

    expect([first.status, replay.status]).toEqual([200, 200]);
    expect(fake.calls.emails).toBe(1);
    expect(fake.subjects[0]).toContain(order.number);
    for (const text of [
      "199,00 zł",
      String(P24_ORDER_ID),
      "/admin-panel/orders/cancelled",
      `/order/details/${id}`,
    ]) {
      expect(fake.emailBodies[0]).toContain(text);
    }

    // A wrong amount is refused each time, so P24 repeats it. The first e-mail fails, so the second notification sends.
    const unpaid = await seedInitiatedP24();
    const overpaid = notification(unpaid.sessionId, 25000);
    fake.reset();
    fake.mode.emails = "down";
    const refused = [(await postP24Status(overpaid)).status];
    expect(fake.subjects).toEqual([]);
    fake.mode.emails = "ok";
    refused.push((await postP24Status(overpaid)).status);
    refused.push((await postP24Status(overpaid)).status);

    expect(refused).toEqual([400, 400, 400]);
    expect(fake.subjects).toHaveLength(1);
    expect(fake.emailBodies[0]).toContain("250,00 zł");
    expect(fake.calls.verify).toBe(0);
    expect((await readOrder(unpaid.id))?.fulfillment?.status).toBe("UNPAID");
  });
});
