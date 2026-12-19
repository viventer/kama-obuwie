import { beforeEach, describe, expect, it, vi } from "vitest";
import {
  approveReturnAction,
  checkRefundAction,
  confirmStockCheckedAction,
  confirmTransferRefundAction,
  retryRefundAction,
  retryStepAction,
  settleRefundAction,
} from "@/modules/returns/actions";
import type { ApproveReturn, StoreReturn } from "@/modules/returns/schemas";
import { refundDocumentHtml } from "@/modules/returns/server/documents";
import { checkPendingRefunds } from "@/modules/returns/server/refund";
import { getDocumentItems } from "@/modules/returns/server/refund-steps";
import { requireReturn } from "@/modules/returns/server/return-document";
import { adminDB } from "@/server/firebase";
import { fake } from "../../drivers/fakeServices";
import { offerSizeAvailability, readOrder } from "../../drivers/orders";
import { postP24Refund, refundNotification } from "../../drivers/p24";
import { isolateTests } from "../../support/intTests";
import { asRole } from "../../support/session";
import { PAID, SESSION, seedReturns } from "./refund-setup";

isolateTests();

const HOUR_MS = 60 * 60 * 1000;
const WHOLE = { a: 1, b: 2 };

let logged: ReturnType<typeof vi.spyOn>;
beforeEach(() => {
  logged = vi.spyOn(console, "error").mockImplementation(() => {});
  vi.spyOn(console, "warn").mockImplementation(() => {});
});

const admin = <T>(run: () => Promise<T>) => asRole("ADMIN", run);

/** Everything that came back goes on stock, unless `fields` say more. */
const approval = (
  quantities: Record<string, number>,
  amount: number,
  fields: Partial<ApproveReturn> = {},
): ApproveReturn => ({
  returnId: "r1",
  parcelAtHand: false,
  lines: Object.entries(quantities).map(([lineItemId, quantity]) => ({
    lineItemId,
    quantity,
    restock: quantity,
  })),
  amount,
  ...fields,
});
const approve = (...args: Parameters<typeof approval>) =>
  admin(() => approveReturnAction(approval(...args)));

const taken = () => [...fake.p24Refunds.taken.values()];
const stockOf = async (offers: { a: string; b: string }) => [
  await offerSizeAvailability(offers.a, "38"),
  await offerSizeAvailability(offers.b, "38"),
];

/** What P24 sends about the attempt with this index. */
async function notify(status: 0 | 1, attempt = -1, id = "r1") {
  const { refund } = await requireReturn(id);
  const { requestId, refundsUuid } = refund!.attempts.at(attempt)!;
  const { amount } = refund!;
  return postP24Refund(
    refundNotification({
      requestId,
      refundsUuid,
      sessionId: SESSION,
      amount,
      status,
    }),
  );
}

/** As if the last request had been sent two hours ago. */
async function letTimePass(id = "r1") {
  const { refund } = await requireReturn(id);
  const past = new Date(Date.now() - 2 * HOUR_MS).toISOString();
  refund!.attempts.at(-1)!.startedAt = past;
  await adminDB
    .collection("returns")
    .doc(id)
    .update({ refund, statusChangedAt: past });
}

describe("approval of a return paid in P24", () => {
  it("two approvals at once give one refund and one return to stock, finished once by P24", async () => {
    const { orderId, offers } = await seedReturns({ r1: WHOLE });

    const results = await Promise.all([
      approve(WHOLE, PAID),
      approve(WHOLE, PAID),
    ]);

    expect(results.map(({ ok }) => ok).sort()).toEqual([false, true]);
    expect(results.find(({ ok }) => !ok)).toMatchObject({
      error: { code: "CONFLICT" },
    });
    // The whole order, so with the delivery.
    expect(taken()).toMatchObject([{ amount: PAID, sessionId: SESSION }]);
    expect(fake.p24Refunds.urlStatus).toMatch(/\/api\/p24\/refund$/);
    expect(await stockOf(offers)).toEqual(["3", "4"]);
    const pending = await requireReturn("r1");
    expect(pending.status).toBe("REFUND_PENDING");
    expect(pending.stockRestoredAt).toBeDefined();
    expect(pending.refundDocument).toBeUndefined();
    expect((await readOrder(orderId))?.refund?.type).toBe("NONE");

    const statuses = await Promise.all([notify(0), notify(0)]);
    statuses.push(await notify(0));

    expect(statuses.map(({ status }) => status)).toEqual([200, 200, 200]);
    const done = await requireReturn("r1");
    expect(done).toMatchObject({
      status: "DONE",
      refund: { status: "DONE", attempts: [{ result: "DONE" }] },
      refundDocument: { filePath: expect.stringMatching(/^refund-documents/) },
      refundEmailSentAt: expect.any(String),
    });
    expect(done.history).toHaveLength(pending.history.length + 1);
    const order = await readOrder(orderId);
    expect(order?.refund).toMatchObject({
      type: "FULL",
      amount: { amount: "408.99" },
    });
    // A returned order was still sold.
    expect(order?.fulfillment?.status).toBe("SENT");
    expect(await stockOf(offers)).toEqual(["3", "4"]);
  });

  it("a lost answer is never paid twice: the same ids are sent again and a late confirmation ends it", async () => {
    const { orderId, offers } = await seedReturns({ r1: { b: 1 } });
    fake.p24Refunds.mode.create = "lost";
    fake.p24Refunds.mode.list = "late";

    expect(await approve({ b: 1 }, 10000)).toMatchObject({
      ok: true,
      data: { status: "NEEDS_CHECK" },
    });
    const first = await requireReturn("r1");
    expect(first).toMatchObject({
      problem: "REFUND_UNKNOWN",
      refund: { status: "UNKNOWN" },
      stockRestoredLineIds: ["b"],
    });

    const input = { returnId: "r1" };
    // Within an hour a missing refund proves nothing.
    expect(await admin(() => checkRefundAction(input))).toMatchObject({
      data: {
        status: "NEEDS_CHECK",
        warnings: [expect.stringContaining("nie pokazuje jeszcze")],
      },
    });
    expect((await requireReturn("r1")).problem).toBe("REFUND_UNKNOWN");
    // The other ways to pay are closed.
    for (const result of [
      await approve({ b: 1 }, 10000),
      await admin(() => retryRefundAction(input)),
    ]) {
      expect(result).toMatchObject({ error: { code: "CONFLICT" } });
    }

    await letTimePass();
    await admin(() => checkRefundAction(input));
    expect(await requireReturn("r1")).toMatchObject({
      problem: "REFUND_REFUSED",
      refund: { attempts: [{ result: "UNCONFIRMED" }] },
    });
    expect(await approve({ b: 1 }, 10000)).toMatchObject({
      error: { code: "CONFLICT" },
    });

    fake.p24Refunds.mode.create = "ok";
    await admin(() => retryRefundAction(input));
    const retried = await requireReturn("r1");
    expect(retried.problem).toBe("REFUND_UNKNOWN");
    expect(retried.refund?.refundsUuids).toEqual(first.refund?.refundsUuids);
    expect(taken()).toHaveLength(1);

    await notify(0);
    expect((await requireReturn("r1")).status).toBe("DONE");
    expect((await readOrder(orderId))?.refund).toMatchObject({
      type: "PARTIAL",
      amount: { amount: "100.00" },
    });
    expect(await stockOf(offers)).toEqual(["2", "3"]);
  });

  it("a refused refund marks nothing as paid back, returns the stock once and is sent again under new ids", async () => {
    const { orderId, offers } = await seedReturns({ r1: { a: 1 } });
    fake.p24Refunds.mode.create = "reject";

    expect(await approve({ a: 1 }, 19900)).toMatchObject({
      data: {
        status: "NEEDS_CHECK",
        warnings: [expect.stringContaining("Za mało środków")],
      },
    });
    expect(await requireReturn("r1")).toMatchObject({
      problem: "REFUND_REFUSED",
      refund: { attempts: [{ result: "REJECTED" }] },
    });
    expect((await readOrder(orderId))?.refund).toMatchObject({ type: "NONE" });
    expect(await stockOf(offers)).toEqual(["3", "2"]);

    const retry = () => admin(() => retryRefundAction({ returnId: "r1" }));
    // P24 cannot be read: nothing is sent.
    fake.p24Refunds.mode.create = "ok";
    fake.p24Refunds.mode.list = "down";
    expect(await retry()).toMatchObject({ error: { code: "EXTERNAL" } });
    expect(taken()).toHaveLength(0);

    fake.p24Refunds.mode.list = "ok";
    const results = await Promise.all([retry(), retry()]);
    expect(results.filter(({ ok }) => ok)).toHaveLength(1);
    expect(taken()).toHaveLength(1);
    expect((await requireReturn("r1")).refund?.attempts).toHaveLength(2);

    // News about the older attempt does not touch the newer one.
    await notify(1, 0);
    expect((await requireReturn("r1")).status).toBe("REFUND_PENDING");
    await notify(0);
    expect((await requireReturn("r1")).status).toBe("DONE");
    expect(await stockOf(offers)).toEqual(["3", "2"]);

    // A second payout would be a fault of P24. It has to be loud, once, and the return stays DONE.
    logged.mockClear();
    const { history } = await requireReturn("r1");
    await notify(0, 0);
    await notify(0, 0);
    const alarmed = await requireReturn("r1");
    expect(alarmed.status).toBe("DONE");
    expect(alarmed.history).toHaveLength(history.length + 1);
    expect(alarmed.history.at(-1)?.text).toContain("dwa razy");
    expect(logged).toHaveBeenCalledTimes(1);
  });

  it("a rejection sent by P24 later frees the money of the order", async () => {
    const { orderId } = await seedReturns({ r1: { a: 1 } });
    await approve({ a: 1 }, 19900);
    expect((await notify(1)).status).toBe(200);
    expect(await requireReturn("r1")).toMatchObject({
      status: "NEEDS_CHECK",
      problem: "REFUND_REFUSED",
    });
    expect((await readOrder(orderId))?.refund?.storeRefunds).toMatchObject({
      r1: { status: "REFUSED" },
    });
  });

  it("an approval that P24 cannot confirm as payable changes nothing", async () => {
    const { offers } = await seedReturns({ r1: { a: 1 } });
    const session = fake.sessions.get(SESSION)!;
    const cases = {
      unpaid: ["CONFLICT", () => fake.sessions.delete(SESSION)],
      unverified: [
        "CONFLICT",
        () => fake.sessions.set(SESSION, { ...session, status: 1 }),
      ],
      silent: [
        "EXTERNAL",
        () => {
          fake.mode.lookup = "down";
        },
      ],
    } as const;
    for (const [name, [code, prepare]] of Object.entries(cases)) {
      prepare();
      const result = await approve({ a: 1 }, 19900);
      expect(result, name).toMatchObject({ error: { code } });
    }
    expect((await requireReturn("r1")).status).toBe("DELIVERED");
    expect(await stockOf(offers)).toEqual(["2", "2"]);
  });

  it("the server checks the pairs and the amount", async () => {
    await seedReturns({ r1: { b: 1 } });
    const cases = [
      ["too many pairs", "INVALID", approval({ b: 3 }, 30000)],
      ["a line of another order", "INVALID", approval({ x: 1 }, 10000)],
      [
        "a changed amount without a reason",
        "INVALID",
        approval({ b: 1 }, 9000),
      ],
      [
        "more than the payment",
        "CONFLICT",
        approval({ b: 1 }, PAID + 1, { changeReason: "Pomyłka" }),
      ],
    ] as const;
    for (const [name, code, input] of cases) {
      const result = await admin(() => approveReturnAction(input));
      expect(result, name).toMatchObject({ error: { code } });
    }
    // It would end as paid back without any money.
    expect(
      await admin(() => confirmTransferRefundAction(approval({ b: 1 }, 10000))),
    ).toMatchObject({ error: { code: "CONFLICT" } });
    expect(taken()).toHaveLength(0);
    expect((await requireReturn("r1")).status).toBe("DELIVERED");
  });
});

it("two returns of one order: the delivery comes with the rest and the sum never exceeds the payment", async () => {
  await seedReturns({ r1: { a: 1 }, r2: { b: 2 }, r3: { b: 1 } });
  expect(await approve({ a: 1 }, 19900)).toMatchObject({ ok: true });
  // Too much with the first one, also with a reason.
  expect(
    await approve({ b: 2 }, 21000, { returnId: "r2", changeReason: "Pomyłka" }),
  ).toMatchObject({ error: { code: "CONFLICT" } });
  expect(await approve({ b: 2 }, 20999, { returnId: "r2" })).toMatchObject({
    ok: true,
  });
  // Every pair is taken.
  expect(
    await approve({ b: 1 }, 1, { returnId: "r3", changeReason: "Pomyłka" }),
  ).toMatchObject({ error: { code: "CONFLICT" } });
  expect(taken().reduce((sum, { amount }) => sum + amount, 0)).toBe(PAID);
});

it("cash on delivery is confirmed by the employee and never asks P24", async () => {
  const { orderId, offers } = await seedReturns(
    { r1: { b: 1 } },
    { cashOnDelivery: true },
  );
  const input = approval({ b: 1 }, 10000);
  expect(await admin(() => approveReturnAction(input))).toMatchObject({
    error: { code: "CONFLICT" },
  });

  const confirm = () => admin(() => confirmTransferRefundAction(input));
  const results = await Promise.all([confirm(), confirm()]);

  expect(results.filter(({ ok }) => ok)).toMatchObject([
    { data: { status: "DONE", warnings: [] } },
  ]);
  expect(await requireReturn("r1")).toMatchObject({
    refund: { method: "TRANSFER", status: "DONE", attempts: [] },
    refundDocument: { filePath: expect.any(String) },
    refundEmailSentAt: expect.any(String),
  });
  expect((await readOrder(orderId))?.refund?.type).toBe("PARTIAL");
  expect(await stockOf(offers)).toEqual(["2", "3"]);
  expect(fake.requests.filter(({ url }) => /refund/.test(url))).toEqual([]);
});

it("an employee settles an unknown refund by hand, and 'not paid' keeps the ids", async () => {
  await seedReturns({ r1: { a: 1 } });
  fake.p24Refunds.mode.create = "lost";
  await approve({ a: 1 }, 19900);
  const settle = (refunded: boolean) =>
    admin(() => settleRefundAction({ returnId: "r1", refunded }));

  await settle(false);
  expect(await requireReturn("r1")).toMatchObject({
    problem: "REFUND_REFUSED",
    refund: { attempts: [{ result: "UNCONFIRMED" }] },
  });
  expect(await settle(false)).toMatchObject({ error: { code: "CONFLICT" } });
  expect(await settle(true)).toMatchObject({
    data: { status: "DONE", warnings: [] },
  });
  // P24 confirms the same attempt later: nothing new.
  logged.mockClear();
  await notify(0);
  expect(logged).not.toHaveBeenCalled();
});

it("the job finishes a refund whose notification never came and leaves the one P24 is silent about", async () => {
  await seedReturns({ r1: { a: 1 } });
  await approve({ a: 1 }, 19900);
  taken()[0].status = 1;
  const run = () =>
    admin(() => checkPendingRefunds({ kind: "system", name: "qstash" }));

  await run();
  expect((await requireReturn("r1")).status).toBe("REFUND_PENDING");
  await letTimePass();
  fake.p24Refunds.mode.list = "down";
  await run();
  expect((await requireReturn("r1")).status).toBe("REFUND_PENDING");
  fake.p24Refunds.mode.list = "ok";
  await run();
  expect((await requireReturn("r1")).status).toBe("DONE");
});

it("a notification that is forged or does not match changes nothing", async () => {
  await seedReturns({ r1: { a: 1 } });
  await approve({ a: 1 }, 19900);
  const { refund } = await requireReturn("r1");
  const own = {
    ...refund!.attempts[0],
    sessionId: SESSION,
    amount: 19900,
    status: 0,
  } as const;
  const cases = [
    ["unsigned change", 400, { ...refundNotification(own), amount: 1 }],
    ["another amount", 200, refundNotification({ ...own, amount: 1 })],
    ["another session", 200, refundNotification({ ...own, sessionId: "x" })],
    ["unknown id", 200, refundNotification({ ...own, refundsUuid: "x" })],
  ] as const;
  for (const [name, status, body] of cases) {
    expect((await postP24Refund(body)).status, name).toBe(status);
  }
  expect((await requireReturn("r1")).status).toBe("REFUND_PENDING");
});

describe("stock of a return", () => {
  it("a line that stays off the stock changes neither the amount nor the other line", async () => {
    const { offers } = await seedReturns({ r1: WHOLE });
    await approve(WHOLE, PAID, {
      lines: [
        { lineItemId: "a", quantity: 1, restock: 0 },
        { lineItemId: "b", quantity: 2, restock: 1 },
      ],
    });
    expect(await stockOf(offers)).toEqual(["2", "3"]);
    expect(taken()).toMatchObject([{ amount: PAID }]);
  });

  /** A finished refund of both lines, with the stock step in the given state. */
  const seedFinished = (fields: Partial<StoreReturn>) =>
    seedReturns(
      { r1: WHOLE },
      {
        status: "DONE",
        refund: {
          method: "P24",
          amount: PAID,
          products: 39900,
          delivery: 999,
          lines: approval(WHOLE, PAID).lines,
          status: "DONE",
          attempts: [],
          refundsUuids: [],
        },
        stockRestoreStartedAt: new Date(Date.now() - HOUR_MS).toISOString(),
        ...fields,
      },
    );
  const retryStock = () =>
    admin(() => retryStepAction({ returnId: "r1", step: "STOCK" }));
  const confirmStock = () =>
    admin(() => confirmStockCheckedAction({ returnId: "r1" }));

  it("a repeat restores only the failed line, and only once", async () => {
    const { offers } = await seedFinished({
      stockRestoredLineIds: ["a"],
      stockFailedLineIds: ["b"],
    });
    expect(await confirmStock()).toMatchObject({ error: { code: "CONFLICT" } });
    const results = await Promise.all([retryStock(), retryStock()]);
    expect(results.filter(({ ok }) => ok)).toHaveLength(1);
    expect(await stockOf(offers)).toEqual(["2", "4"]);
    expect((await requireReturn("r1")).stockRestoredAt).toBeDefined();
  });

  it("an unknown result is never repeated and is closed by hand", async () => {
    const { offers } = await seedFinished({ stockRestoredLineIds: ["a"] });
    expect(await retryStock()).toMatchObject({ error: { code: "CONFLICT" } });
    expect(await confirmStock()).toMatchObject({ data: { status: "DONE" } });
    expect(await confirmStock()).toMatchObject({ error: { code: "CONFLICT" } });
    expect(await stockOf(offers)).toEqual(["2", "2"]);
    const { history, stockRestoredAt } = await requireReturn("r1");
    expect(stockRestoredAt).toBeDefined();
    expect(history.at(-1)).toMatchObject({ by: { kind: "USER" } });
  });
});

it("the refund document holds 23/123 of VAT and adds up to the refunded amount", async () => {
  for (const source of ["ALLEGRO", "SHOP"] as const) {
    const item = { name: "Buty", quantity: 1, value: "123.00" };
    const html = refundDocumentHtml([item], source);
    expect(html).toContain("podatku PTU: 23.00 zł");
    expect(html).toContain("sprzedaży netto: 100.00 zł");
  }

  const { orderId } = await seedReturns({ r1: WHOLE });
  await approve(WHOLE, 35000, { changeReason: "Ślady noszenia" });
  const items = getDocumentItems(
    await requireReturn("r1"),
    (await readOrder(orderId))!,
  );
  expect(items.map(({ value }) => value)).toEqual([
    "199.00",
    "200.00",
    "9.99",
    "-58.99",
  ]);
  expect(refundDocumentHtml(items, "SHOP")).toContain("protokołu: 350.00 zł");
});
