import { expect, it } from "vitest";
import { placeOrder } from "../../drivers/checkout";
import { orderSalesDay, readOrder, seedDtcOffer } from "../../drivers/orders";
import { readDtcSalesDay } from "../../drivers/stats";
import { asAnonymous } from "../../support/session";
import { codFrontendOrder, isolateTests } from "../orders/_fixtures";

isolateTests();

it("the line price and the day's revenue come from the offer's DTC price, not the price sent in the cart", async () => {
  const { id: offerId } = await seedDtcOffer();
  const res = await asAnonymous(() =>
    placeOrder(codFrontendOrder(offerId, { price: 0.01 })),
  );
  expect(res.status).toBe(201);
  const order = await readOrder((await res.json<{ id: string }>()).id);
  const sales = await readDtcSalesDay(orderSalesDay(order!.createdAt)!);

  expect({
    price: order!.lineItems[0]?.price.amount,
    revenue: sales?.revenue,
  }).toEqual({ price: "199.00", revenue: 19900 });
});
