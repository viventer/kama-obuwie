import type { ProductListingData } from "@/modules/catalog/schemas";

/** Minimal valid listing row (`ProductListingData` has no Zod schema, so the compiler guards the shape). */
export const listingProduct = (
  overrides: Partial<ProductListingData> = {},
): ProductListingData => ({
  thumbnailUrl: "https://example.invalid/t.jpg",
  price: "100.00",
  id: "p1",
  brand: "Marka",
  colorVariantName: "czarny",
  isActive: true,
  availability: { "38": 1 },
  ...overrides,
});
