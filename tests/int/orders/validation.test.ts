import { expect, it } from "vitest";
import { placeOrder } from "../../drivers/checkout";
import { offerSizeAvailability, seedDtcOffer } from "../../drivers/orders";
import {
  codFrontendOrder,
  expectClientRefusal,
  isolateTests,
} from "../../support/intTests";
import { asAnonymous } from "../../support/session";

isolateTests();

it("an out-of-stock size and a body without an address are refused with a message for the customer", async () => {
  const { id: offerId } = await seedDtcOffer({
    availability: { "38": { value: "0" }, "39": { value: "2" } },
  });
  const order = codFrontendOrder(offerId, { size: "39" });

  const outOfStock = await asAnonymous(() =>
    placeOrder(codFrontendOrder(offerId)),
  );
  const noAddress = await asAnonymous(() =>
    placeOrder({
      ...order,
      checkoutData: { ...order.checkoutData, address: null },
    }),
  );

  await expectClientRefusal(outOfStock);
  expect(outOfStock.status).toBe(409);
  await expectClientRefusal(noAddress);
  expect(noAddress.status).toBe(400);
  expect(await offerSizeAvailability(offerId, "39")).toBe("2");
});
