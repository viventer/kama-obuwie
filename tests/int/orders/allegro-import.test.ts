import { beforeEach, expect, it } from "vitest";
import type { AllegroOrder } from "@/modules/orders/schemas";
import { fake } from "../../drivers/fakeServices";
import {
  connectFakeAllegro,
  importAllegroOrders,
  offerSizeAvailability,
  ordersByAllegroId,
  seedDtcOffer,
} from "../../drivers/orders";
import { isolateTests } from "../../support/intTests";
import { testRedis } from "../../support/redis";

isolateTests();

beforeEach(async () => {
  await testRedis().del(
    "allegro:lastEventId",
    `allegro:orderImport:${ALLEGRO_ID}`,
  );
  await connectFakeAllegro();
});

const ALLEGRO_ID = "allegro-order-1";
const price = (amount: string) => ({ amount, currency: "PLN" as const });

const paidOrder: AllegroOrder = {
  id: ALLEGRO_ID,
  messageToSeller: null,
  buyer: {
    id: "buyer-1",
    email: "jan@test.local",
    login: "jan",
    firstName: "Jan",
    lastName: "Kowalski",
    phoneNumber: null,
    companyName: null,
    guest: false,
    preferences: { language: "pl-PL" },
  },
  payment: {
    id: "payment-1",
    type: "ONLINE",
    provider: "P24",
    finishedAt: "2026-01-01T00:00:00.000Z",
    paidAmount: price("199.00"),
  },
  status: "READY_FOR_PROCESSING",
  fulfillment: { status: "NEW" },
  delivery: {
    address: {
      firstName: "Jan",
      lastName: "Kowalski",
      street: "Testowa 1B / 2",
      city: "Warszawa",
      zipCode: "00-001",
      countryCode: "PL",
      companyName: null,
      phoneNumber: null,
    },
    method: { id: "method-1", name: "Kurier" },
    pickupPoint: null,
    cost: price("0.00"),
    smart: true,
    calculatedNumberOfPackages: 1,
  },
  invoice: null,
  lineItems: [
    {
      id: "line-1",
      offer: {
        id: "allegro-offer-1",
        name: "Sneakersy",
        external: { id: "Marka MC-001 [AB2Cr38]" },
      },
      quantity: 1,
      originalPrice: price("199.00"),
      price: price("199.00"),
    },
  ],
  surcharges: [],
  summary: { totalToPay: price("199.00") },
  updatedAt: "2026-01-01T00:00:00.000Z",
};

async function expectOneImport(offerId: string) {
  const orders = await ordersByAllegroId(ALLEGRO_ID);
  expect(orders).toHaveLength(1);
  expect(orders[0]).toMatchObject({
    salesChannel: "AL1",
    paymentType: "ALLEGRO_ONLINE",
    allegroPayment: { id: "payment-1", paidAmount: price("199.00") },
    lineItems: [{ offer: { id: offerId, SKU: "AB2C", size: "38" } }],
    summary: { totalToPay: price("199.00") },
    stats: { counted: true, revenue: 19900 },
  });
  expect(await offerSizeAvailability(offerId, "38")).toBe("1");
}

it("a paid Allegro order is imported once and takes the stock once, also on a second run", async () => {
  const { id: offerId } = await seedDtcOffer({ SKU: "AB2C" });
  fake.allegroOrders.set(ALLEGRO_ID, paidOrder);

  expect(await importAllegroOrders()).toBe(200);
  await expectOneImport(offerId);
  expect(await importAllegroOrders()).toBe(200);
  await expectOneImport(offerId);
});

it("two runs at the same moment import an order once", async () => {
  const { id: offerId } = await seedDtcOffer({ SKU: "AB2C" });
  fake.allegroOrders.set(ALLEGRO_ID, paidOrder);

  await Promise.all([importAllegroOrders(), importAllegroOrders()]);
  await expectOneImport(offerId);
});

it("an order cancelled in Allegro is cancelled in the app and leaves the sales stats", async () => {
  await seedDtcOffer({ SKU: "AB2C" });
  fake.allegroOrders.set(ALLEGRO_ID, paidOrder);
  await importAllegroOrders();

  fake.allegroOrders.set(ALLEGRO_ID, { ...paidOrder, status: "CANCELLED" });
  await importAllegroOrders();

  const orders = await ordersByAllegroId(ALLEGRO_ID);
  expect(orders).toHaveLength(1);
  expect(orders[0]).toMatchObject({
    fulfillment: { status: "CANCELLED" },
    stats: { counted: false },
  });
  expect(orders[0].statusChangedAt).toBeTruthy();
});

it("an order sent in Allegro Sales Center becomes sent in the app and stays in the sales stats", async () => {
  await seedDtcOffer({ SKU: "AB2C" });
  fake.allegroOrders.set(ALLEGRO_ID, paidOrder);
  await importAllegroOrders();

  fake.allegroOrders.set(ALLEGRO_ID, {
    ...paidOrder,
    fulfillment: { status: "SENT" },
  });
  await importAllegroOrders();

  const orders = await ordersByAllegroId(ALLEGRO_ID);
  expect(orders).toHaveLength(1);
  expect(orders[0]).toMatchObject({
    fulfillment: { status: "SENT" },
    stats: { counted: true, revenue: 19900 },
  });
});
