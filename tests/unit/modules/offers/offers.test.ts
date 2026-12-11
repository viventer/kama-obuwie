import { describe, expect, it } from "vitest";
import { buildSaleTerms } from "@/modules/offers/server/allegro/saleTerms";

const full = {
  sellingPrices: { AL1: "149.99" },
  shippingRates: { AL1: { allegroId: "rate-1", name: "x" } },
  returnPolicy: { AL1: "ret-1" },
  impliedWarranty: { AL1: "warr-1" },
} as never;

describe("buildSaleTerms", () => {
  it("maps price, shipping rates and after-sales services of the AL1 channel", () => {
    const result = buildSaleTerms(full);
    expect(result.sellingMode).toEqual({
      price: { amount: "149.99", currency: "PLN" },
    });
    expect(result.delivery).toEqual({ shippingRates: { id: "rate-1" } });
    expect(result.afterSalesServices).toMatchObject({
      returnPolicy: { id: "ret-1" },
      impliedWarranty: { id: "warr-1" },
    });
  });

  it("reports each missing part with its own message", () => {
    const messageWithout = (key: string) => {
      const partial = { ...(full as object), [key]: undefined } as never;
      try {
        buildSaleTerms(partial);
        return null;
      } catch (error) {
        return error instanceof Error ? error.message : String(error);
      }
    };
    const patterns = {
      sellingPrices: /ceny/,
      shippingRates: /stawek/,
      returnPolicy: /zwrotów/,
      impliedWarranty: /reklamacji/,
    };
    const matches = Object.fromEntries(
      Object.entries(patterns).map(([key, re]) => [
        key,
        re.test(messageWithout(key) ?? ""),
      ]),
    );
    expect(matches).toEqual({
      sellingPrices: true,
      shippingRates: true,
      returnPolicy: true,
      impliedWarranty: true,
    });
  });
});
