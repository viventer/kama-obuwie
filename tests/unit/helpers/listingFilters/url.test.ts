import { describe, expect, it } from "vitest";
import {
  DEFAULT_LISTING_FILTERS_STATE,
  type ListingFiltersState,
} from "@/modules/storefront/listingFilters/types";
import {
  parseListingFiltersFromSearch,
  serializeListingFiltersToSearchParams,
} from "@/modules/storefront/listingFilters/url";

const full: ListingFiltersState = {
  sort: "priceDesc",
  sizes: ["38", "39"],
  priceRanges: [
    { from: 0, to: 99.99 },
    { from: 150.01, to: Infinity },
  ],
  colors: ["czarny"],
  externalMaterials: ["skóra"],
  fastenings: ["zamek"],
  rootCategory: "obuwie damskie",
  categoryId: "baleriny",
};

describe("listing filters URL", () => {
  it("round-trips: serialize -> parse returns the same state, in Polish keys", () => {
    const params = serializeListingFiltersToSearchParams(full);
    expect({
      sort: params.get("sort"),
      size: params.get("rozmiar"),
      price: params.get("cena"),
      gender: params.get("plec"),
    }).toEqual({
      sort: "cena-malejaco",
      size: "38,39",
      price: "0-99.99,150.01-Infinity",
      gender: "damskie",
    });
    expect(parseListingFiltersFromSearch(`?${params.toString()}`)).toEqual(
      full,
    );
  });

  it("keeps foreign params (q, page) and overwrites its own without mutating the base", () => {
    const base = new URLSearchParams("q=buty&rozmiar=99&page=3");
    const params = serializeListingFiltersToSearchParams(
      { ...DEFAULT_LISTING_FILTERS_STATE, sizes: ["38"] },
      base,
    );
    expect({
      q: params.get("q"),
      page: params.get("page"),
      size: params.get("rozmiar"),
      baseSize: base.get("rozmiar"),
    }).toEqual({ q: "buty", page: "3", size: "38", baseSize: "99" });
  });

  it("turns an empty or garbage URL into the default state", () => {
    expect(parseListingFiltersFromSearch("")).toEqual(
      DEFAULT_LISTING_FILTERS_STATE,
    );
    expect(
      parseListingFiltersFromSearch(
        "?sort=zly&plec=obce&cena=abc,x-y&rozmiar=,,",
      ),
    ).toEqual(DEFAULT_LISTING_FILTERS_STATE);
  });
});
