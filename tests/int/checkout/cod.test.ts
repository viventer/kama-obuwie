import { expect, it } from "vitest";
import { salesDayFromCreatedAt } from "@/modules/stats/sales";
import { placeOrder } from "../../drivers/checkout";
import { fake } from "../../drivers/fakeServices";
import {
  connectFakeAllegro,
  countOrders,
  offerSizeAvailability,
  readOrder,
  seedDtcOffer,
} from "../../drivers/orders";
import { readDtcSalesDay } from "../../drivers/stats";
import { buildFrontendOrder } from "../../fixtures/frontend-order";
import {
  codFrontendOrder,
  expectClientRefusal,
  isolateTests,
} from "../../support/intTests";
import { asAnonymous } from "../../support/session";

isolateTests();

const allegroPatches = () =>
  fake.requests
    .filter(
      ({ method, url }) =>
        method === "PATCH" && url === "/sale/product-offers/al1-38",
    )
    .map(({ body }) => body);

it("a cash-on-delivery order is created at the offer's price, not the price sent in the cart, reduces the offer's availability, subtracts the pair at Allegro and counts in the day's sales", async () => {
  await connectFakeAllegro();
  // Allegro holds another number than the app: the sale must subtract, not overwrite.
  fake.allegroOffers.set("al1-38", {
    stock: { available: 5, unit: "PAIR" },
    publication: { status: "ACTIVE" },
  });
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

  expect(body).toEqual({
    id: body.id,
    number: order?.number,
    totalToPay: { amount: "199.00", currency: "PLN" },
  });
  expect(order?.paymentType).toBe("COD");
  expect(order?.fulfillment?.status).toBe("NEW");
  expect(order?.summary.totalToPay.amount).toBe("199.00");
  expect(order?.lineItems[0]?.price.amount).toBe("199.00");
  expect(await offerSizeAvailability(offerId, "38")).toBe("1");
  expect(allegroPatches()).toEqual([{ stock: { available: 4, unit: "PAIR" } }]);
  expect(
    await readDtcSalesDay(salesDayFromCreatedAt(order!.createdAt)!),
  ).toMatchObject({ revenue: 19900, orders: 1 });
});

it("two customers buying the last pair at the same moment: one gets it, the other is refused and no order is saved", async () => {
  const { id: offerId } = await seedDtcOffer({
    availability: { "38": { value: "1" } },
  });

  const results = await asAnonymous(() =>
    Promise.all([
      placeOrder(codFrontendOrder(offerId)),
      placeOrder(codFrontendOrder(offerId)),
    ]),
  );

  expect(results.map(({ status }) => status).sort()).toEqual([201, 409]);
  expect(await countOrders()).toBe(1);
  expect(await offerSizeAvailability(offerId, "38")).toBe("0");
});

it("two cart lines of one size are refused when together they exceed the stock, also of the other items", async () => {
  const { id: offerId } = await seedDtcOffer({
    availability: { "38": { value: "1" }, "39": { value: "2" } },
  });

  const res = await asAnonymous(() =>
    placeOrder(
      buildFrontendOrder({
        items: [
          { offerId, size: "39" },
          { offerId, size: "38" },
          { offerId, size: "38" },
        ],
      }),
    ),
  );

  await expectClientRefusal(res);
  expect(await countOrders()).toBe(0);
  expect(await offerSizeAvailability(offerId, "38")).toBe("1");
  expect(await offerSizeAvailability(offerId, "39")).toBe("2");
});

it("a store sale takes the last pair off Allegro also when Allegro sold one the app does not know about, and never activates an ended offer", async () => {
  await connectFakeAllegro();
  const { id: offerId } = await seedDtcOffer({
    availability: { "38": { value: "3" } },
    allegroOffersIds: { AL1: { "38": "al1-38" } },
  });
  const buy = async () => {
    const res = await asAnonymous(() => placeOrder(codFrontendOrder(offerId)));
    expect(res.status).toBe(201);
  };

  fake.allegroOffers.set("al1-38", {
    stock: { available: 1, unit: "PAIR" },
    publication: { status: "ACTIVE" },
  });
  await buy();
  const ended = {
    stock: { available: 0, unit: "PAIR" },
    publication: { status: "ENDED" },
  };
  expect(allegroPatches()).toEqual([ended]);

  // The app still has pairs, Allegro has none.
  await buy();
  expect(allegroPatches()).toEqual([ended]);
});
