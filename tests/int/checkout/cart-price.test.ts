import { describe, expect } from "vitest";
import { placeOrder } from "../../drivers/checkout";
import { orderSalesDay, readOrder, seedDtcOffer } from "../../drivers/orders";
import { readDtcSalesDay } from "../../drivers/stats";
import { knownBug } from "../../support/known-bug";
import { asAnonymous } from "../../support/session";
import { codFrontendOrder, isolateTests } from "../orders/_fixtures";

isolateTests();

describe("cena pozycji zamówienia", () => {
  knownBug(
    "B7",
    "cena pozycji i przychód dnia biorą się z ceny DTC oferty, a nie z ceny wpisanej w koszyku",
    async () => {
      const { id: offerId } = await seedDtcOffer();
      const res = await asAnonymous(() => placeOrder(codFrontendOrder(offerId, { price: 0.01 })));
      const text = await res.text();
      if (res.status !== 201) throw new Error(`precondition: checkout zwrócił ${res.status}: ${text}`);
      const { id } = JSON.parse(text) as { id?: string };
      if (!id) throw new Error("precondition: odpowiedź bez id");

      const order = await readOrder(id);
      if (!order) throw new Error("precondition: brak zamówienia w bazie");
      const day = orderSalesDay(order.createdAt);
      if (!day) throw new Error("precondition: createdAt nie mapuje się na dzień sprzedaży");
      const sales = await readDtcSalesDay(day);

      expect({
        price: order.lineItems[0]?.price.amount,
        revenue: sales?.revenue ?? null,
      }).toEqual({ price: "199.00", revenue: 19900 });
    },
  );
});
