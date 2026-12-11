import { afterAll, beforeEach, expect, it, vi } from "vitest";
import { placeOrder } from "../../drivers/checkout";
import {
  connectFakeAllegro,
  offerSizeAvailability,
  orderSalesDay,
  readOrder,
  seedDtcOffer,
} from "../../drivers/orders";
import { readDtcSalesDay } from "../../drivers/stats";
import { asAnonymous } from "../../support/session";
import { codFrontendOrder, isolateTests } from "../orders/_fixtures";

isolateTests();

// Resend reads RESEND_BASE_URL when its module loads, so the stand-in has to run before the app is imported.
const fake = await vi.hoisted(async () => {
  const { startP24Fake } = await import("../../drivers/p24Fake");
  return startP24Fake();
});

afterAll(() => fake.close());
beforeEach(() => fake.reset());

it("a cash-on-delivery order is created, reduces the offer's availability, lowers the stock at Allegro and counts in the day's sales", async () => {
  await connectFakeAllegro();
  fake.allegroOffers.set("al1-38", {});
  const { id: offerId } = await seedDtcOffer({
    allegroOffersIds: { AL1: { "38": "al1-38" } },
  });
  expect(await offerSizeAvailability(offerId, "38")).toBe("2");

  const res = await asAnonymous(() => placeOrder(codFrontendOrder(offerId)));
  expect(res.status).toBe(201);
  const body = await res.json<{ id: string }>();
  const order = await readOrder(body.id);

  const totalToPay = { amount: "199.00", currency: "PLN" };
  expect(body).toEqual({
    id: body.id,
    number: order?.number,
    totalToPay,
    order: { summary: { totalToPay } },
  });
  expect(order?.paymentType).toBe("COD");
  expect(order?.fulfillment?.status).toBe("NEW");
  expect(order?.summary.totalToPay.amount).toBe("199.00");
  expect(await offerSizeAvailability(offerId, "38")).toBe("1");
  expect(fake.requests.filter((r) => r.url.includes("/sale/"))).toEqual([
    {
      method: "PATCH",
      url: "/sale/product-offers/al1-38",
      body: {
        stock: { available: 1, unit: "PAIR" },
        publication: { status: "ACTIVE" },
      },
    },
  ]);
  expect(await readDtcSalesDay(orderSalesDay(order!.createdAt)!)).toMatchObject(
    { revenue: 19900, orders: 1 },
  );
});
