import { describe, expect, it } from "vitest";
import {
  parseListingFiltersFromSearch,
  parsePageFromSearch,
  rootCategoryToUrlSlug,
  serializeListingFiltersToSearchParams,
} from "@/helpers/listingFilters/url";
import {
  DEFAULT_LISTING_FILTERS_STATE,
  type ListingFiltersState,
} from "@/helpers/listingFilters/types";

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

describe("serializeListingFiltersToSearchParams", () => {
  it("stan domyślny daje pusty URL", () => {
    expect(serializeListingFiltersToSearchParams(DEFAULT_LISTING_FILTERS_STATE).toString()).toBe("");
  });

  it("używa polskich kluczy i slugów", () => {
    const params = serializeListingFiltersToSearchParams(full);
    expect(params.get("sort")).toBe("cena-malejaco");
    expect(params.get("rozmiar")).toBe("38,39");
    expect(params.get("cena")).toBe("0-99.99,150.01-Infinity");
    expect(params.get("plec")).toBe("damskie");
    expect(params.get("kategoria")).toBe("baleriny");
  });

  it("zachowuje obce parametry (q, page), nadpisuje własne", () => {
    const base = new URLSearchParams("q=buty&rozmiar=99&page=3");
    const params = serializeListingFiltersToSearchParams(
      { ...DEFAULT_LISTING_FILTERS_STATE, sizes: ["38"] },
      base,
    );
    expect(params.get("q")).toBe("buty");
    expect(params.get("page")).toBe("3");
    expect(params.get("rozmiar")).toBe("38");
    expect(base.get("rozmiar")).toBe("99");
  });
});

describe("parseListingFiltersFromSearch", () => {
  it("round-trip: serialize -> parse zwraca ten sam stan", () => {
    const search = serializeListingFiltersToSearchParams(full).toString();
    expect(parseListingFiltersFromSearch(`?${search}`)).toEqual(full);
    expect(parseListingFiltersFromSearch(search)).toEqual(full);
  });

  it("pusty i śmieciowy URL daje stan domyślny", () => {
    expect(parseListingFiltersFromSearch("")).toEqual(DEFAULT_LISTING_FILTERS_STATE);
    expect(
      parseListingFiltersFromSearch("?sort=zly&plec=obce&cena=abc,x-y&rozmiar=,,"),
    ).toEqual(DEFAULT_LISTING_FILTERS_STATE);
  });

  it("przycina spacje i pomija puste elementy list", () => {
    expect(parseListingFiltersFromSearch("?rozmiar=38, 39,,").sizes).toEqual(["38", "39"]);
  });
});

describe("parsePageFromSearch / rootCategoryToUrlSlug", () => {
  it("numer strony: poprawny, brakujący, zerowy, ujemny, nieliczbowy", () => {
    expect(parsePageFromSearch("?page=4")).toBe(4);
    expect(parsePageFromSearch("")).toBe(1);
    expect(parsePageFromSearch("?page=0")).toBe(1);
    expect(parsePageFromSearch("?page=-2")).toBe(1);
    expect(parsePageFromSearch("?page=abc")).toBe(1);
  });

  it("slug kategorii głównej", () => {
    expect(rootCategoryToUrlSlug("obuwie dziecięce")).toBe("dzieciece");
    expect(rootCategoryToUrlSlug(undefined)).toBeUndefined();
  });
});
