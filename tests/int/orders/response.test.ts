import { describe, expect } from "vitest";
import { placeOrder } from "../../drivers/checkout";
import { seedDtcOffer } from "../../drivers/orders";
import { knownBug } from "../../support/known-bug";
import { asAnonymous } from "../../support/session";
import { codFrontendOrder, isolateTests } from "./_fixtures";

isolateTests();

describe("odpowiedź checkoutu", () => {
  // Klient (components/store/checkout/CheckoutForms.tsx) po POST czyta:
  // - response.data.id: gtag transaction_id, /order/thank-you/:id, POST /api/p24/register { orderId }
  // - response.data.order (całe zamówienie): gtag value z summary.totalToPay.amount
  // Numer nie jest brany z ciała POST. Thank-you ładuje zamówienie z Firestore po id
  // i dopiero stamtąd bierze orderData.number (Trustmate).
  knownBug("B9", "odpowiedź checkoutu zawiera tylko id i numer zamówienia", async () => {
    const { id: offerId } = await seedDtcOffer();
    const res = await asAnonymous(() => placeOrder(codFrontendOrder(offerId)));
    const text = await res.text();
    if (res.status !== 201) throw new Error(`precondition: checkout zwrócił ${res.status}: ${text}`);

    const body = JSON.parse(text) as Record<string, unknown>;
    expect(Object.keys(body).sort()).toEqual(["id", "number"]);
    expect(typeof body.id).toBe("string");
    expect(typeof body.number).toBe("string");
    expect(String(body.id).length).toBeGreaterThan(0);
    expect(String(body.number).length).toBeGreaterThan(0);
  });
});
