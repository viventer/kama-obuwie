import { expect, it } from "vitest";
import { placeOrder } from "../../drivers/checkout";
import {
  deleteOrder,
  offerSizeAvailability,
  orderSalesDay,
  readOrder,
  seedDtcOffer,
} from "../../drivers/orders";
import { readDtcSalesDay } from "../../drivers/stats";
import { knownBug } from "../../support/known-bug";
import { asAnonymous, asRole } from "../../support/session";
import { codFrontendOrder, isolateTests } from "./_fixtures";

isolateTests();

async function placeAndDelete() {
  const { id: offerId } = await seedDtcOffer();
  const res = await asAnonymous(() => placeOrder(codFrontendOrder(offerId)));
  if (res.status !== 201)
    throw new Error(
      `precondition: checkout returned ${res.status}: ${await res.text()}`,
    );
  const { id } = await res.json<{ id: string }>();
  const order = await readOrder(id);
  const day = orderSalesDay(order!.createdAt)!;
  expect(await readDtcSalesDay(day)).toMatchObject({
    revenue: 19900,
    orders: 1,
  });

  const removed = await asRole("ADMIN", () => deleteOrder(id));
  if (removed.status !== 200)
    throw new Error(
      `precondition: DELETE returned ${removed.status}: ${await removed.text()}`,
    );
  expect(await readOrder(id)).toBeNull();
  return { offerId, day };
}

knownBug(
  "B1",
  "deleting an order restores the offer's availability",
  async () => {
    const { offerId } = await placeAndDelete();
    expect(await offerSizeAvailability(offerId, "38")).toBe("2");
  },
);

it("deleting an order takes its sale out of salesDaily", async () => {
  const { day } = await placeAndDelete();
  expect(await readDtcSalesDay(day)).toMatchObject({
    revenue: 0,
    cogs: 0,
    orders: 0,
  });
});
