import type { z } from "zod";
import { OfferSchema } from "@/firebase/schemas/offersSchemas";
import { parseFixture } from "./build";

export type OfferOverrides = Partial<z.input<typeof OfferSchema>>;

/** DTC offer (price 199.00) with 2 pairs in sizes 38 and 39. `availability[size].value` is a string. */
export function buildOffer(overrides: OfferOverrides = {}) {
  return parseFixture("offer", OfferSchema, {
    title: "Sneakersy Marka czarne",
    productId: null,
    signature: "Marka MC-001 czarny",
    colorVariantName: "czarny",
    thumbnail: "https://example.invalid/t.jpg",
    sellingPrices: { DTC: "199.00" },
    initialSellingPrices: { DTC: "199.00" },
    shippingRates: { DTC: { allegroId: "rates-1" } },
    availability: { "38": { value: "2" }, "39": { value: "2" } },
    createdAt: "2026-01-01T00:00:00.000Z",
    updatedAt: "2026-01-01T00:00:00.000Z",
    ...overrides,
  });
}
