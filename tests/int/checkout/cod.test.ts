import { expect, it } from "vitest";
import { salesDayFromCreatedAt } from "@/modules/stats/sales";
import { placeOrder } from "../../drivers/checkout";
import { fake } from "../../drivers/fakeServices";
import {
  connectFakeAllegro,
  offerSizeAvailability,
  readOrder,
  seedDtcOffer,
} from "../../drivers/orders";
import { readDtcSalesDay } from "../../drivers/stats";
import { codFrontendOrder, isolateTests } from "../../support/intTests";
import { asAnonymous } from "../../support/session";

isolateTests();

it("a cash-on-delivery order is created at the offer's price, not the price sent in the cart, reduces the offer's availability, lowers the stock at Allegro and counts in the day's sales", async () => {
  await connectFakeAllegro();
  fake.allegroOffers.set("al1-38", {});
  const { id: offerId } = await seedDtcOffer({
    allegroOffersIds: { AL1: { "38": "al1-38" } },
  });
  expect(await offerSizeAvailability(offerId, "38")).toBe("2");

  const res = await asAnonymous(() =>
    placeOrder(codFrontendOrder(offerId, { price: 0.01 })),
  );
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
  expect(order?.lineItems[0]?.price.amount).toBe("199.00");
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
  expect(
    await readDtcSalesDay(salesDayFromCreatedAt(order!.createdAt)!),
  ).toMatchObject({ revenue: 19900, orders: 1 });
});
