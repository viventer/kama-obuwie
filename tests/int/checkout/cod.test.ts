import { describe, expect, it } from "vitest";
import { placeOrder } from "../../drivers/checkout";
import { offerSizeAvailability, orderSalesDay, readOrder, seedDtcOffer } from "../../drivers/orders";
import { readDtcSalesDay } from "../../drivers/stats";
import { asAnonymous } from "../../support/session";
import { codFrontendOrder, isolateTests } from "../orders/_fixtures";

isolateTests();

describe("checkout za pobraniem", () => {
  it("zamówienie za pobraniem powstaje, maleje dostępność oferty, a przychód dnia liczy się z ceny serwerowej", async () => {
    const { id: offerId } = await seedDtcOffer();
    const before = await offerSizeAvailability(offerId, "38");
    expect(before).toBe("2");

    const res = await asAnonymous(() => placeOrder(codFrontendOrder(offerId)));
    expect(res.status).toBe(201);
    const body = await res.json<{ id?: string }>();
    expect(typeof body.id).toBe("string");

    const order = await readOrder(body.id!);
    expect(order?.paymentType).toBe("COD");
    expect(order?.fulfillment?.status).toBe("NEW");
    expect(order?.summary.totalToPay.amount).toBe("199.00");
    expect(await offerSizeAvailability(offerId, "38")).toBe("1");

    const day = orderSalesDay(order!.createdAt);
    expect(day).toBeTruthy();
    const sales = await readDtcSalesDay(day!);
    // Cena DTC 199.00 → 19900 groszy. Koszyk podaje tę samą kwotę; rozjazd cen jest w B7.
    expect(sales).toMatchObject({ revenue: 19900, orders: 1 });
  });
});
