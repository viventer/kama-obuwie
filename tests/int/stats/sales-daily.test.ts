import { describe, expect, it } from "vitest";
import { placeOrder } from "../../drivers/checkout";
import { orderSalesDay, readOrder, seedDtcOffer } from "../../drivers/orders";
import { readDtcSalesDay } from "../../drivers/stats";
import { asAnonymous } from "../../support/session";
import { codFrontendOrder, isolateTests } from "../orders/_fixtures";

isolateTests();

describe("statystyki sprzedaży", () => {
  it("przychód w salesDaily za zamówienie za pobraniem jest liczony z ceny oferty w bazie", async () => {
    const { id: offerId } = await seedDtcOffer({
      sellingPrices: { DTC: "199.00" },
      initialSellingPrices: { DTC: "199.00" },
    });
    const res = await asAnonymous(() => placeOrder(codFrontendOrder(offerId)));
    expect(res.status).toBe(201);
    const { id } = await res.json<{ id: string }>();
    const order = await readOrder(id);
    const day = orderSalesDay(order!.createdAt);
    const sales = await readDtcSalesDay(day!);

    expect(order?.lineItems[0]?.price.amount).toBe("199.00");
    expect(sales).toMatchObject({ revenue: 19900, orders: 1 });
  });
});
