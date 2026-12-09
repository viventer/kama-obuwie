import { describe, expect } from "vitest";
import { buildFrontendOrder } from "../../fixtures/frontend-order";
import { placeOrder } from "../../drivers/checkout";
import { readOrder, seedDtcOffer } from "../../drivers/orders";
import { knownBug } from "../../support/known-bug";
import { asAnonymous } from "../../support/session";
import { isolateTests } from "../orders/_fixtures";

isolateTests();

describe("adres dostawy", () => {
  // ID w helperze: NEW-1.<krok>-<n>. Wzorzec knownBug nie przyjmuje NEW-1.3a-1.
  knownBug("NEW-1.3-1", "zamówienie powstaje, gdy klient nie podał numeru mieszkania", async () => {
    const { id: offerId } = await seedDtcOffer();
    const res = await asAnonymous(() =>
      placeOrder(
        buildFrontendOrder({
          checkoutData: {
            paymentMethod: "COD",
            address: {
              city: "Warszawa",
              postalCode: "00-001",
              street: "Testowa",
              buildingNumber: "1",
            },
          },
          items: [{ offerId, price: 199, size: "38", quantity: 1 }],
        }),
      ),
    );
    expect(res.status).toBe(201);
    const body = await res.json<{ id?: string }>();
    const order = body.id ? await readOrder(body.id) : null;
    expect(order?.paymentType).toBe("COD");
  });
});
