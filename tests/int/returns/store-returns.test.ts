import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { POST as openOrderRoute } from "@/app/api/returns/order/route";
import { changeAvailability } from "@/modules/offers/server/service";
import { createOrder } from "@/modules/orders/server/service";
import type { StoreReturn } from "@/modules/returns/schemas";
import {
  getCustomerOrders,
  getCustomerReturn,
  getReturnCard,
  getReturnsList,
} from "@/modules/returns/server/queries";
import {
  changeReturn,
  requireReturn,
} from "@/modules/returns/server/return-document";
import { openSession } from "@/modules/returns/server/session";
import {
  offerSizeAvailability,
  readOrder,
  seedDtcOffer,
} from "../../drivers/orders";
import { connectFakeInpostGlobal } from "../../drivers/returns";
import { buildOrder } from "../../fixtures/order";
import { buildMockupReturns } from "../../fixtures/returns";
import { seedOrder, seedStoreReturn } from "../../fixtures/seed";
import { isolateTests } from "../../support/intTests";
import { callRoute, type RouteHandler } from "../../support/route";
import { asAnonymous, asRole } from "../../support/session";

isolateTests();

const panelUser = { kind: "user", userId: "u1", role: "VERIFIED" } as const;

async function seedMockups() {
  const { orders, returns } = buildMockupReturns();
  await Promise.all([
    ...orders.map((order) =>
      seedOrder(order as Parameters<typeof seedOrder>[0]),
    ),
    ...returns.map((item) => seedStoreReturn(JSON.parse(JSON.stringify(item)))),
  ]);
  return { orders, returns };
}

beforeEach(() => {
  vi.spyOn(console, "error").mockImplementation(() => {});
});

describe("orders", () => {
  it("every new order gets the e-mail in lower case, the typed one stays", async () => {
    const offer = await seedDtcOffer();
    const order = buildOrder("COD");
    order.lineItems[0].offer.id = offer.id;
    const id = await createOrder({
      ...order,
      buyer: { ...order.buyer, email: "Jan.Kowalski@Test.local" },
    });
    expect(await readOrder(id)).toMatchObject({
      buyerEmailLower: "jan.kowalski@test.local",
      buyer: { email: "Jan.Kowalski@Test.local" },
    });
  });
});

describe("refund of a return and its reservation in the order", () => {
  /** An order for `pairs` pairs of one line, paid 199.00, with delivered returns r1 to r3. */
  async function seedReturns(pairs: number) {
    const order = buildOrder("COD");
    order.lineItems[0].quantity = pairs;
    const orderId = await seedOrder(order);
    const [template] = buildMockupReturns().returns.filter(
      ({ status }) => status === "DELIVERED",
    );
    const lineItemId = order.lineItems[0].id;
    for (const id of ["r1", "r2", "r3"]) {
      await seedStoreReturn({
        ...JSON.parse(JSON.stringify(template)),
        id,
        orderId,
        items: [{ lineItemId, quantity: 1, reason: "NONE" }],
      });
    }
    const save = (
      id: string,
      refundStatus: NonNullable<StoreReturn["refund"]>["status"],
      amount: number,
      state: Pick<StoreReturn, "status" | "problem">,
    ) =>
      changeReturn(id, () => ({
        ...state,
        refund: {
          method: "P24",
          amount,
          products: amount,
          delivery: 0,
          lines: [{ lineItemId, quantity: 1, restock: 1 }],
          status: refundStatus,
          attempts: [],
          refundsUuids: [],
        },
      }));
    const start = (id: string, amount: number) =>
      save(id, "PENDING", amount, { status: "REFUND_PENDING", problem: null });
    return { orderId, save, start };
  }

  /** Both start at once: one gets the money, and the other leaves no trace in either document. */
  async function expectOneWinner(pairs: number, amount: number) {
    const { orderId, start } = await seedReturns(pairs);
    const results = await Promise.allSettled([
      start("r1", amount),
      start("r2", amount),
    ]);
    expect(results.map(({ status }) => status).sort()).toEqual([
      "fulfilled",
      "rejected",
    ]);
    expect(results.find(({ status }) => status === "rejected")).toMatchObject({
      reason: { code: "CONFLICT" },
    });
    const winner = results[0].status === "fulfilled" ? "r1" : "r2";
    const loser = await requireReturn(winner === "r1" ? "r2" : "r1");
    expect(loser.status).toBe("DELIVERED");
    expect(loser.refund).toBeUndefined();
    const { refund } = (await readOrder(orderId))!;
    expect(Object.keys(refund?.storeRefunds ?? {})).toEqual([winner]);
    // Nothing is confirmed, so the order is not marked as returned.
    expect(refund?.type).toBe("NONE");
  }

  it("two returns of one order at the same time cannot pay back more than the payment", () =>
    expectOneWinner(2, 15000));

  it("two returns of one order at the same time cannot pay back one pair twice", () =>
    expectOneWinner(1, 5000));

  it("a refund that P24 confirms late is saved above the limit, a new one is refused", async () => {
    const { orderId, save, start } = await seedReturns(1);
    await start("r1", 19900);
    await save("r1", "REFUSED", 19900, {
      status: "NEEDS_CHECK",
      problem: "REFUND_REFUSED",
    });
    // The refused one frees its amount and its pair.
    await start("r2", 19900);

    const done = { status: "DONE", problem: null } as const;
    await save("r1", "DONE", 19900, done);
    expect((await requireReturn("r1")).status).toBe("DONE");
    expect((await readOrder(orderId))?.refund).toMatchObject({
      amount: { amount: "199.00" },
      storeRefunds: { r1: { status: "DONE" }, r2: { status: "PENDING" } },
    });

    // A bank transfer is DONE at once, so it is checked like a new refund.
    await expect(save("r3", "DONE", 100, done)).rejects.toMatchObject({
      code: "CONFLICT",
    });
    expect((await requireReturn("r3")).status).toBe("DELIVERED");
  });
});

it("a return to stock reports our stock of every item apart from a failure of Allegro", async () => {
  const offer = await seedDtcOffer({
    // No Allegro account is connected here, so every request to it fails.
    allegroOffersIds: { AL1: { "38": "allegro-38" } },
  });
  const item = (SKU: string | undefined, size: string) => ({
    quantity: 1,
    offer: { SKU, size },
  });
  const { stock, warnings } = await asRole("ADMIN", () =>
    changeAvailability(panelUser, {
      items: [
        // Firestore refuses to search for such a value, so nothing is saved.
        item(new (class Unsearchable {})() as unknown as string, "38"),
        item(offer.sku, "38"),
        item(offer.sku, "47"),
        item("no-such-sku", "38"),
        item(undefined, "38"),
      ],
      salesChannel: "DTC",
    }),
  );
  expect(stock).toEqual(["FAILED", "SAVED", "MISSING", "MISSING", "MISSING"]);
  expect(warnings).toHaveLength(2);
  expect(warnings[0]).toContain("(baza danych)");
  expect(warnings[1]).toContain("(Allegro)");
  expect(await offerSizeAvailability(offer.id, "38")).toBe("3");
});

it("two decisions at the same time: one wins, the other gets CONFLICT", async () => {
  await seedMockups();
  const start = () =>
    changeReturn("demo-return-B4TRW94", () => ({ status: "REFUND_PENDING" }));
  const results = await Promise.allSettled([start(), start()]);
  expect(results.filter(({ status }) => status === "fulfilled")).toHaveLength(
    1,
  );
  expect(results.find(({ status }) => status === "rejected")).toMatchObject({
    reason: { code: "CONFLICT" },
  });
});

describe("panel", () => {
  it("shows store returns also when Allegro does not answer", async () => {
    const { returns } = await seedMockups();
    // No Allegro account is connected here.
    const list = await getReturnsList(panelUser);
    expect(list.allegroFailed).toBe(true);
    expect(list.rows).toHaveLength(returns.length);
    expect(list.rows.find(({ number }) => number === "F6XPU88")).toMatchObject({
      status: "DONE",
      problem: "STOCK",
      amount: 19999,
    });
  });

  it("the card of the rest of an order knows the earlier refund and suggests the delivery", async () => {
    await seedMockups();
    const card = await getReturnCard(panelUser, "demo-return-S7PAR56-2");
    expect(card.order).toMatchObject({ delivery: 999, maxRefund: 2998 });
    expect(
      card.lines.map(({ lineItemId, declared, refunded }) => [
        lineItemId,
        declared,
        refunded,
      ]),
    ).toEqual([
      ["s1", 0, 1],
      ["s2", 1, 0],
    ]);
  });
});

describe("customer's form", () => {
  const post = (body: unknown, ip = "10.0.0.1") =>
    callRoute(openOrderRoute as RouteHandler, {
      method: "POST",
      path: "/api/returns/order",
      headers: { "x-fah-client-ip": ip },
      body,
    });

  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it("shows only the orders of the session, without private data", async () => {
    await seedMockups();
    await asAnonymous(async () => {
      expect(await getCustomerOrders()).toBeNull();
      await openSession({
        email: "tomasz.zielinski@example.com",
        orderIds: ["demo-order-H9DQS64"],
      });
      const orders = await getCustomerOrders();
      expect(orders?.map(({ number }) => number)).toEqual(["H9DQS64"]);
      // The account number and the phone stay in the panel.
      expect(JSON.stringify(orders)).not.toMatch(/46999900|600100202/);
      expect(await getCustomerReturn("demo-return-B4TRW94")).toBeNull();
      const own = await getCustomerReturn("demo-return-H9DQS64");
      expect(own?.orderNumber).toBe("H9DQS64");
    });
  });

  it("is closed without the InPost keys and limits the tries per e-mail and per IP address", async () => {
    const body = (email: string) => ({ orderNumber: "K7M-PX24", email });
    expect((await post(body("a@example.com"))).status).toBe(404);

    connectFakeInpostGlobal();
    expect((await post({ orderNumber: "1", email: "x" })).status).toBe(400);

    // Another address each time: the typed e-mail alone has to stop it, whatever the case of its letters.
    const statuses: number[] = [];
    for (let i = 0; i < 6; i += 1) {
      const email = i % 2 ? "Victim@example.com" : "victim@example.com";
      statuses.push((await post(body(email), `10.0.1.${i}`)).status);
    }
    expect(statuses.slice(0, 5)).not.toContain(429);
    expect(statuses[5]).toBe(429);

    const perIp: number[] = [];
    for (let i = 0; i < 31; i += 1) {
      perIp.push((await post(body(`u${i}@example.com`), "10.0.2.1")).status);
    }
    expect(perIp.indexOf(429)).toBe(30);
  });
});
