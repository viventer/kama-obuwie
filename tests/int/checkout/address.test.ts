import { expect } from "vitest";
import { buildFrontendOrder } from "../../fixtures/frontend-order";
import { placeOrder } from "../../drivers/checkout";
import { readOrder, seedDtcOffer } from "../../drivers/orders";
import { knownBug } from "../../support/known-bug";
import { asAnonymous } from "../../support/session";
import { isolateTests } from "../orders/_fixtures";

isolateTests();

knownBug("B27", "an order is created when the customer gives no apartment number", async () => {
  const { id: offerId } = await seedDtcOffer();
  const res = await asAnonymous(() =>
    placeOrder(
      buildFrontendOrder({
        checkoutData: {
          paymentMethod: "COD",
          address: { city: "Warszawa", postalCode: "00-001", street: "Testowa", buildingNumber: "1" },
        },
        items: [{ offerId, price: 199, size: "38", quantity: 1 }],
      }),
    ),
  );
  expect(res.status).toBe(201);
  const { id } = await res.json<{ id?: string }>();
  expect((id ? await readOrder(id) : null)?.paymentType).toBe("COD");
});
