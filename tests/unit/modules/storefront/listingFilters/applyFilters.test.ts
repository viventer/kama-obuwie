import { describe, expect, it } from "vitest";
import { applyListingFilters } from "@/modules/storefront/listingFilters/applyFilters";
import {
  DEFAULT_LISTING_FILTERS_STATE,
  type ListingFiltersState,
} from "@/modules/storefront/listingFilters/types";
import { listingProduct } from "../../../../fixtures/listing";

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
    filters: {
      color: "czarny",
      externalMaterial: ["skóra"],
      fastening: ["sznurowane"],
    },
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
  it("filters by size: only pieces in stock count, ranges match both ends", () => {
    expect({
      inStock: ids(applyListingFilters(products, state({ sizes: ["39"] }))),
      range: ids(applyListingFilters(products, state({ sizes: ["35"] }))),
    }).toEqual({ inStock: ["b"], range: ["c"] });
  });

  it("filters by root category, category and colour; a product without the attribute drops out", () => {
    expect({
      root: ids(
        applyListingFilters(products, state({ rootCategory: "obuwie męskie" })),
      ),
      category: ids(
        applyListingFilters(products, state({ categoryId: "baleriny" })),
      ),
      color: ids(applyListingFilters(products, state({ colors: ["biały"] }))),
    }).toEqual({ root: ["b"], category: ["a"], color: ["b"] });
  });

  it("sums price ranges (OR) and combines filters of different types with AND", () => {
    expect({
      or: ids(
        applyListingFilters(
          products,
          state({
            priceRanges: [
              { from: 0, to: 100 },
              { from: 150, to: 250 },
            ],
          }),
        ),
      ),
      and: ids(
        applyListingFilters(
          products,
          state({ priceRanges: [{ from: 0, to: 100 }], sizes: ["39"] }),
        ),
      ),
    }).toEqual({ or: ["a", "b", "c"], and: ["b"] });
  });

  it("sorts by price and keeps ties in the original order", () => {
    expect({
      asc: ids(applyListingFilters(products, state({ sort: "priceAsc" }))),
      desc: ids(applyListingFilters(products, state({ sort: "priceDesc" }))),
    }).toEqual({ asc: ["b", "c", "a"], desc: ["a", "b", "c"] });
  });
});
