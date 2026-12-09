import { describe, expect, it } from "vitest";
import {
  getAvailableListingSizes,
  getListingFacets,
} from "@/helpers/listingFilters/facets";
import { listingProduct } from "../../../fixtures/listing";

describe("getAvailableListingSizes", () => {
  it("pomija wyprzedane, rozwija zakresy, sortuje numerycznie", () => {
    const sizes = getAvailableListingSizes([
      listingProduct({ availability: { "40": 1, "39": 0 } }),
      listingProduct({ availability: { "34-35": 2, "9": 1 } }),
    ]);
    expect(sizes).toEqual(["9", "34", "35", "40"]);
  });
});

describe("getListingFacets", () => {
  const products = [
    listingProduct({
      id: "1",
      price: "50.00",
      availability: { "38": 1 },
      categoryId: "c-b",
      filters: { color: "czarny", externalMaterial: ["skóra"], fastening: ["zamek"] },
    }),
    listingProduct({
      id: "2",
      price: "150.00",
      availability: { "40": 0 },
      categoryId: "c-a",
      filters: { color: "biały", externalMaterial: ["skóra", "tkanina"] },
    }),
    listingProduct({ id: "3", price: "300.00", availability: { "38": 2 }, categoryId: "c-a" }),
  ];

  it("kolory i materiały są unikalne i posortowane po polsku", () => {
    const facets = getListingFacets(products);
    expect(facets.colors).toEqual(["biały", "czarny"]);
    expect(facets.externalMaterials).toEqual(["skóra", "tkanina"]);
    expect(facets.fastenings).toEqual(["zamek"]);
  });

  it("kategorie: malejąco po liczności, potem alfabetycznie, z etykietami", () => {
    const facets = getListingFacets(products, undefined, { "c-a": "Alfa" });
    expect(facets.categories).toEqual([
      { id: "c-a", label: "Alfa", count: 2 },
      { id: "c-b", label: "c-b", count: 1 },
    ]);
  });

  it("rozmiary dla kategorii obuwia: zagwarantowany zakres z flagą dostępności", () => {
    const { sizes } = getListingFacets(products, "obuwie damskie");
    expect(sizes.map((s) => s.value)).toEqual(
      ["35", "36", "37", "38", "39", "40", "41", "42", "43"],
    );
    expect(sizes.find((s) => s.value === "38")?.available).toBe(true);
    expect(sizes.find((s) => s.value === "40")?.available).toBe(false);
  });

  it("bez kategorii głównej tylko rozmiary ze stanem", () => {
    expect(getListingFacets(products).sizes).toEqual([{ value: "38", available: true }]);
  });

  it("przedziały cenowe puste przy małym rozstępie", () => {
    expect(getListingFacets([listingProduct({ price: "100.00" })]).priceRanges).toEqual([]);
    expect(getListingFacets(products).priceRanges).toHaveLength(3);
  });
});
