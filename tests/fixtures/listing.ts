import type { ProductListingData } from "@/firebase/schemas/productsSchemas";

/** Typ ProductListingData nie ma schematu Zod (czysty typ TS), więc kształt pilnuje kompilator. Minimalna, poprawna pozycja listingu; nadpisuj tylko to, co istotne dla testu. */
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
