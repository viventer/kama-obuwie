import { describe, expect, it } from "vitest";
import {
  applyListingFilters,
  countActiveFilters,
  hasActiveFilters,
} from "@/helpers/listingFilters/applyFilters";
import {
  DEFAULT_LISTING_FILTERS_STATE,
  type ListingFiltersState,
} from "@/helpers/listingFilters/types";
import { listingProduct } from "../../../fixtures/listing";

const state = (patch: Partial<ListingFiltersState>): ListingFiltersState => ({
  ...DEFAULT_LISTING_FILTERS_STATE,
  ...patch,
});

const products = [
  listingProduct({
    id: "a",
    price: "200.00",
    availability: { "38": 1, "39": 0 },
    rootCategory: "obuwie damskie",
    categoryId: "baleriny",
    filters: { color: "czarny", externalMaterial: ["skóra"], fastening: ["sznurowane"] },
  }),
  listingProduct({
    id: "b",
    price: "100.00",
    availability: { "39": 2 },
    rootCategory: "obuwie męskie",
    categoryId: "sneakersy",
    filters: { color: "biały", externalMaterial: ["tkanina"] },
  }),
  listingProduct({ id: "c", price: "100.00", availability: { "34-35": 1 } }),
];
const ids = (list: typeof products) => list.map((p) => p.id);

describe("applyListingFilters", () => {
  it("domyślny stan nie filtruje ani nie zmienia kolejności", () => {
    expect(ids(applyListingFilters(products, DEFAULT_LISTING_FILTERS_STATE))).toEqual(["a", "b", "c"]);
  });

  it("rozmiar liczy tylko dostępne sztuki, zakresy pasują do krańców", () => {
    expect(ids(applyListingFilters(products, state({ sizes: ["39"] })))).toEqual(["b"]);
    expect(ids(applyListingFilters(products, state({ sizes: ["35"] })))).toEqual(["c"]);
  });

  it("kategoria główna i kategoria", () => {
    expect(ids(applyListingFilters(products, state({ rootCategory: "obuwie męskie" })))).toEqual(["b"]);
    expect(ids(applyListingFilters(products, state({ categoryId: "baleriny" })))).toEqual(["a"]);
  });

  it("kolor, materiał i zapięcie: produkt bez atrybutu odpada", () => {
    expect(ids(applyListingFilters(products, state({ colors: ["biały"] })))).toEqual(["b"]);
    expect(ids(applyListingFilters(products, state({ externalMaterials: ["skóra", "tkanina"] })))).toEqual(["a", "b"]);
    expect(ids(applyListingFilters(products, state({ fastenings: ["sznurowane"] })))).toEqual(["a"]);
  });

  it("przedziały cenowe są sumowane (OR), a filtry różnych typów łączone przez AND", () => {
    expect(
      ids(applyListingFilters(products, state({ priceRanges: [{ from: 0, to: 100 }] }))),
    ).toEqual(["b", "c"]);
    expect(
      ids(
        applyListingFilters(
          products,
          state({ priceRanges: [{ from: 0, to: 100 }], sizes: ["39"] }),
        ),
      ),
    ).toEqual(["b"]);
  });

  it("sortowanie po cenie jest stabilne dla remisów", () => {
    expect(ids(applyListingFilters(products, state({ sort: "priceAsc" })))).toEqual(["b", "c", "a"]);
    expect(ids(applyListingFilters(products, state({ sort: "priceDesc" })))).toEqual(["a", "b", "c"]);
  });

  it("nie mutuje wejścia", () => {
    const copy = [...products];
    applyListingFilters(products, state({ sort: "priceAsc" }));
    expect(products).toEqual(copy);
  });
});

describe("countActiveFilters / hasActiveFilters", () => {
  it("sort nie liczy się do filtrów, ale czyni stan aktywnym", () => {
    expect(countActiveFilters(state({ sort: "priceAsc" }))).toBe(0);
    expect(hasActiveFilters(state({ sort: "priceAsc" }))).toBe(true);
    expect(hasActiveFilters(DEFAULT_LISTING_FILTERS_STATE)).toBe(false);
    expect(
      countActiveFilters(state({ sizes: ["38", "39"], rootCategory: "obuwie damskie", categoryId: "x" })),
    ).toBe(4);
  });
});
