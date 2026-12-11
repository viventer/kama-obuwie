import { describe, expect, it } from "vitest";
import { getListingFacets } from "@/modules/storefront/listingFilters/facets";
import { listingProduct } from "../../../../fixtures/listing";

describe("getListingFacets", () => {
  const products = [
    listingProduct({
      id: "1",
      price: "50.00",
      availability: { "38": 1 },
      categoryId: "c-b",
      filters: {
        color: "czarny",
        externalMaterial: ["skóra"],
        fastening: ["zamek"],
      },
    }),
    listingProduct({
      id: "2",
      price: "150.00",
      availability: { "40": 0 },
      categoryId: "c-a",
      filters: { color: "biały", externalMaterial: ["skóra", "tkanina"] },
    }),
    listingProduct({
      id: "3",
      price: "300.00",
      availability: { "38": 2 },
      categoryId: "c-a",
    }),
  ];

  it("categories: by count descending, then alphabetically, with labels", () => {
    const facets = getListingFacets(products, undefined, { "c-a": "Alfa" });
    expect(facets.categories).toEqual([
      { id: "c-a", label: "Alfa", count: 2 },
      { id: "c-b", label: "c-b", count: 1 },
    ]);
  });

  it("sizes for a footwear category: the guaranteed range flagged by availability", () => {
    const { sizes } = getListingFacets(products, "obuwie damskie");
    expect(sizes.map((s) => s.value)).toEqual([
      "35",
      "36",
      "37",
      "38",
      "39",
      "40",
      "41",
      "42",
      "43",
    ]);
    expect(sizes.find((s) => s.value === "38")?.available).toBe(true);
    expect(sizes.find((s) => s.value === "40")?.available).toBe(false);
  });
});
