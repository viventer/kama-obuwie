import { describe, expect, it } from "vitest";
import type { Order } from "@/firebase/schemas/ordersSchemas";
import { getOrderAmountInGrosze } from "@/helpers/orders";

const orderWithTotal = (amount: string) =>
  ({ summary: { totalToPay: { amount, currency: "PLN" } } }) as Pick<Order, "summary">;

describe("getOrderAmountInGrosze", () => {
  it("przelicza kwotę tekstową na grosze", () => {
    expect(getOrderAmountInGrosze(orderWithTotal("129.99"))).toBe(12999);
    expect(getOrderAmountInGrosze(orderWithTotal("100"))).toBe(10000);
  });

  it("zaokrągla, zamiast obcinać artefakt float (19.99 * 100 = 1998.9999...)", () => {
    expect(getOrderAmountInGrosze(orderWithTotal("19.99"))).toBe(1999);
    expect(getOrderAmountInGrosze(orderWithTotal("0.29"))).toBe(29);
  });
});
