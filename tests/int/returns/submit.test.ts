import { beforeEach, describe, expect, it, vi } from "vitest";
import { addCalendarDays, getPolandDateString } from "@/lib/datetime";
import type { StoredOrder } from "@/modules/orders/schemas";
import {
  type StoredStoreReturn,
  SubmitReturnSchema,
} from "@/modules/returns/schemas";
import {
  changeReturn,
  readReturnsOfOrders,
  requireReturn,
} from "@/modules/returns/server/return-document";
import { submitReturn } from "@/modules/returns/server/service";
import { openSession } from "@/modules/returns/server/session";
import { buildMockupReturns } from "../../fixtures/returns";
import { seedOrder, seedStoreReturn } from "../../fixtures/seed";
import { isolateTests } from "../../support/intTests";
import { asAnonymous } from "../../support/session";

// The e-mails (K2) and the code from InPost (Z3) are written in parallel with this part, so the test stands in for them.
const world = vi.hoisted(() => ({
  emails: [] as ({ kind: string } & Record<string, unknown>)[],
  emailsDown: false,
  issueCode: null as
    | ((storeReturn: StoredStoreReturn) => Promise<unknown>)
    | null,
}));
vi.mock("@/modules/returns/server/emails", async (importOriginal) => {
  const send = (kind: string) => async (email: Record<string, unknown>) => {
    if (world.emailsDown) throw new Error("Resend is down");
    world.emails.push({ kind, ...email });
  };
  return {
    ...(await importOriginal<object>()),
    sendReturnCreatedEmail: send("code"),
    sendReturnWithoutCodeEmail: send("noCode"),
  };
});
vi.mock("@/modules/returns/server/shipment", async (importOriginal) => ({
  ...(await importOriginal<object>()),
  issueCode: async (storeReturn: StoredStoreReturn) => {
    if (!world.issueCode) throw new Error("InPost is down");
    return world.issueCode(storeReturn);
  },
}));

isolateTests();

const ACCOUNT = { number: "46999900000000123456789012", owner: "Jan Testowy" };
const DAY_MS = 24 * 60 * 60 * 1000;

let logged: string;

beforeEach(async () => {
  Object.assign(world, { emails: [], emailsDown: false, issueCode: null });
  logged = "";
  vi.spyOn(console, "error").mockImplementation((...args) => {
    logged += args.join(" ");
  });
  const { orders, returns } = buildMockupReturns();
  for (const order of orders) await seed(order);
  for (const item of returns) {
    await seedStoreReturn(JSON.parse(JSON.stringify(item)));
  }
});

const seed = (order: StoredOrder) =>
  seedOrder(
    JSON.parse(JSON.stringify(order)) as Parameters<typeof seedOrder>[0],
  );

/** What the browser sends for an order: line id to quantity. */
const submission = (
  number: string,
  quantities: Record<string, number>,
  more: object = {},
) =>
  SubmitReturnSchema.parse({
    orderId: `demo-order-${number}`,
    items: Object.entries(quantities).map(([lineItemId, quantity]) => ({
      lineItemId,
      quantity,
      reason: "NONE",
    })),
    ...more,
  });

/** Submits as a guest who proved this order. */
const submit = (...args: Parameters<typeof submission>) =>
  asAnonymous(async () => {
    const input = submission(...args);
    await openSession({
      email: "guest@example.com",
      orderIds: [input.orderId],
    });
    return submitReturn(input);
  });

const returnsOf = (number: string) =>
  readReturnsOfOrders([`demo-order-${number}`]);

describe("who may submit", () => {
  it("needs a session, and only for its own orders", async () => {
    const input = submission("E3MUL78", { e1: 1 });
    await asAnonymous(async () => {
      await expect(submitReturn(input)).rejects.toMatchObject({
        code: "UNAUTHORIZED",
      });
      await openSession({
        email: "guest@example.com",
        orderIds: ["demo-order-N2LAT56"],
      });
      await expect(submitReturn(input)).rejects.toMatchObject({
        code: "NOT_FOUND",
      });
    });
    expect(await returnsOf("E3MUL78")).toEqual([]);
  });
});

describe("what may be returned", () => {
  it("not more pairs than bought, and no pair twice", async () => {
    await expect(submit("E3MUL78", { e2: 3 })).rejects.toMatchObject({
      code: "INVALID",
    });
    await expect(submit("E3MUL78", { other: 1 })).rejects.toMatchObject({
      code: "INVALID",
    });
    await submit("E3MUL78", { e2: 1 });
    await expect(submit("E3MUL78", { e1: 1, e2: 2 })).rejects.toMatchObject({
      code: "CONFLICT",
    });
    await submit("E3MUL78", { e1: 1, e2: 1 });
    expect(await returnsOf("E3MUL78")).toHaveLength(2);
  });

  it("two submissions at the same time report a pair once", async () => {
    const results = await Promise.allSettled([
      submit("N2LAT56", { n1: 1 }),
      submit("N2LAT56", { n1: 1 }),
      submit("N2LAT56", { n1: 1 }),
    ]);
    const refused = results.filter((result) => result.status === "rejected");
    expect(refused).toHaveLength(2);
    for (const { reason } of refused) {
      expect(reason).toMatchObject({ code: "CONFLICT" });
    }
    expect(await returnsOf("N2LAT56")).toHaveLength(1);
  });

  it("accepts the 60th day after the delivery and refuses the 61st, unsent and cancelled orders", async () => {
    const order = buildMockupReturns().orders.find(
      ({ number }) => number === "N2LAT56",
    )!;
    const deliveredDaysAgo = (days: number) =>
      seed({
        ...order,
        // Noon in Poland, so the change of time does not move the day.
        deliveredAt: `${addCalendarDays(getPolandDateString(), -days)}T11:00:00.000Z`,
      });
    const refused = { code: "CONFLICT" };
    await deliveredDaysAgo(61);
    await expect(submit("N2LAT56", { n1: 1 })).rejects.toMatchObject(refused);
    await expect(submit("W6JYL44", { w1: 1 })).rejects.toMatchObject(refused);
    await expect(submit("X7CAN33", { c1: 1 })).rejects.toMatchObject(refused);
    await deliveredDaysAgo(60);
    await submit("N2LAT56", { n1: 1 });
    expect(await returnsOf("N2LAT56")).toHaveLength(1);
  });

  it("cash on delivery needs a correct account number, other orders refuse one", async () => {
    await expect(submit("Y4CQD89", { y1: 1 })).rejects.toMatchObject({
      code: "INVALID",
    });
    const typo = { ...ACCOUNT, number: ACCOUNT.number.replace(/2$/, "3") };
    expect(() =>
      submission("Y4CQD89", { y1: 1 }, { bankAccount: typo }),
    ).toThrow();
    await expect(
      submit("E3MUL78", { e1: 1 }, { bankAccount: ACCOUNT }),
    ).rejects.toMatchObject({ code: "INVALID" });

    await submit("Y4CQD89", { y1: 1 }, { bankAccount: ACCOUNT });
    const [saved] = await returnsOf("Y4CQD89");
    expect(saved.bankAccount).toEqual(ACCOUNT);
    // The number stays in its field: not in the history, the e-mail or the log.
    expect(JSON.stringify([saved.history, world.emails]) + logged).not.toMatch(
      ACCOUNT.number,
    );
  });
});

describe("after the save", () => {
  it("without a reason the return is saved and the confirmation has the code", async () => {
    const expiresAt = new Date(Date.now() + 14 * DAY_MS).toISOString();
    world.issueCode = async ({ id }) => ({
      issued: true,
      storeReturn: await changeReturn(id, () => ({
        status: "CREATED",
        problem: null,
        inpost: [
          {
            shipmentId: "s1",
            code: "4000000001",
            trackingNumber: "RETURN1",
            expiresAt,
            createdAt: new Date().toISOString(),
          },
        ],
      })),
    });
    const { returnId } = await submit("E3MUL78", { e1: 1 });
    const saved = await requireReturn(returnId);
    expect(saved).toMatchObject({
      status: "CREATED",
      items: [{ lineItemId: "e1", quantity: 1, reason: "NONE" }],
    });
    expect(world.emails).toMatchObject([
      {
        kind: "code",
        to: "guest@example.com",
        code: "4000000001",
        codeExpiresAt: expiresAt,
        submittedAt: saved.createdAt,
        products: 12999,
        total: 12999,
      },
    ]);
  });

  it("a failure of InPost and of the e-mail still gives a success, and the history tells about the e-mail", async () => {
    const first = await submit("E3MUL78", { e1: 1 });
    expect(world.emails.map(({ kind }) => kind)).toEqual(["noCode"]);
    expect((await requireReturn(first.returnId)).history).toHaveLength(1);

    world.emailsDown = true;
    const second = await submit("E3MUL78", { e2: 1 });
    const saved = await requireReturn(second.returnId);
    expect(saved).toMatchObject({ status: "NEEDS_CHECK", problem: "NO_CODE" });
    expect(saved.history).toMatchObject([
      { by: { kind: "CUSTOMER" } },
      { by: { kind: "SYSTEM" }, text: expect.stringContaining("e-maila") },
    ]);
    expect(logged).toContain("returns.submit.email");
    expect(logged).not.toMatch(/example\.com|nowicka/i);
  });
});
