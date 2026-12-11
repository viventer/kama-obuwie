import { describe, expect, it } from "vitest";
import { getOrderAmountInGrosze } from "@/modules/orders/emailData";
import type { Order } from "@/modules/orders/schemas";

const orderWithTotal = (amount: string) =>
  ({ summary: { totalToPay: { amount, currency: "PLN" } } }) as Pick<
    Order,
    "summary"
  >;

describe("getOrderAmountInGrosze", () => {
  it("converts to grosze, rounding float artifacts (19.99 * 100 = 1998.9999...)", () => {
    expect({
      full: getOrderAmountInGrosze(orderWithTotal("129.99")),
      integer: getOrderAmountInGrosze(orderWithTotal("100")),
      float: getOrderAmountInGrosze(orderWithTotal("19.99")),
      small: getOrderAmountInGrosze(orderWithTotal("0.29")),
    }).toEqual({ full: 12999, integer: 10000, float: 1999, small: 29 });
  });
});
