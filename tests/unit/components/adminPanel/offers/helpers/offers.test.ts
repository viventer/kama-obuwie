import { describe, expect, it } from "vitest";
import { convertOfferPartialToAllegroOfferPartial } from "@/components/adminPanel/offers/helpers/offers";

const full = {
  sellingPrices: { AL1: "149.99" },
  shippingRates: { AL1: { allegroId: "rate-1", name: "x" } },
  returnPolicy: { AL1: "ret-1" },
  impliedWarranty: { AL1: "warr-1" },
} as never;

describe("convertOfferPartialToAllegroOfferPartial", () => {
  it("mapuje cenę, stawki wysyłki i usługi posprzedażowe kanału AL1", () => {
    const result = convertOfferPartialToAllegroOfferPartial(full, "AL1");
    expect(result.sellingMode).toEqual({ price: { amount: "149.99", currency: "PLN" } });
    expect(result.delivery).toEqual({ shippingRates: { id: "rate-1" } });
    expect(result.afterSalesServices).toMatchObject({
      returnPolicy: { id: "ret-1" },
      impliedWarranty: { id: "warr-1" },
    });
  });

  it.each([
    ["sellingPrices", /ceny/],
    ["shippingRates", /stawek/],
    ["returnPolicy", /zwrotów/],
    ["impliedWarranty", /reklamacji/],
  ])("brak %s kończy się czytelnym błędem", (key, message) => {
    const partial = { ...(full as object), [key]: undefined } as never;
    expect(() => convertOfferPartialToAllegroOfferPartial(partial, "AL1")).toThrow(message);
  });
});
