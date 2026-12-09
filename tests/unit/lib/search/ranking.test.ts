import { describe, expect, it } from "vitest";
import {
  extractSearchIntent,
  intentBonus,
  rerankSearchResults,
} from "@/lib/search/ranking";
import type { FacetLexicon, SearchDoc } from "@/lib/search/types";
import { listingProduct } from "../../../fixtures/listing";

const lexicon: FacetLexicon = {
  colors: new Map([
    ["czarny", "czarny"],
    ["czarne", "czarny"],
  ]),
  fastenings: new Map([["na rzep", "rzep"]]),
  materials: new Map([["skora", "skóra"]]),
  categories: new Map([
    ["baleriny", "Baleriny"],
    ["buty sportowe", "Buty sportowe"],
  ]),
  features: new Map(),
};

const doc = (id: string, patch: Partial<SearchDoc> = {}): SearchDoc => ({
  ...listingProduct({ id }),
  docId: id,
  title: id,
  categoryName: "Baleriny",
  categoryDisplayName: "Baleriny",
  colorText: "",
  paramsText: [],
  features: [],
  tags: [],
  ...patch,
});

describe("extractSearchIntent", () => {
  it("rozpoznaje kategorię, kolor i materiał niezależnie od diakrytyków i wielkości liter", () => {
    expect(extractSearchIntent("Czarne BALERINY Skóra", lexicon)).toEqual({
      category: "Baleriny",
      color: "czarny",
      material: "skóra",
    });
  });

  it("preferuje dłuższe dopasowania wielowyrazowe", () => {
    expect(extractSearchIntent("buty sportowe", lexicon)).toEqual({
      category: "Buty sportowe",
    });
    expect(extractSearchIntent("buty na rzep", lexicon)).toEqual({ fastening: "rzep" });
  });

  it("nieznane słowa i pusty query dają pustą intencję", () => {
    expect(extractSearchIntent("nike air", lexicon)).toEqual({});
    expect(extractSearchIntent("   ", lexicon)).toEqual({});
  });
});

describe("intentBonus", () => {
  it("sumuje premie: kategoria 2, kolor 1.5, zapięcie 1.5, materiał 1", () => {
    const d = doc("a", {
      filters: { color: "czarny", externalMaterial: ["skóra"], fastening: ["rzep"] },
    });
    expect(
      intentBonus(d, { category: "Baleriny", color: "czarny", fastening: "rzep", material: "skóra" }),
    ).toBe(6);
  });

  it("kolor dopasowuje się także po colorText, brak intencji to 0", () => {
    expect(intentBonus(doc("a", { colorText: "Czarny matowy" }), { color: "czarny" })).toBe(1.5);
    expect(intentBonus(doc("a"), {})).toBe(0);
  });
});

describe("rerankSearchResults", () => {
  it("podnosi dokumenty zgodne z intencją ponad wyższy wynik tekstowy", () => {
    const docs = new Map([
      ["a", doc("a", { categoryName: "Kozaki" })],
      ["b", doc("b", { categoryName: "Baleriny" })],
    ]);
    const ranked = rerankSearchResults(
      [
        { docId: "a", score: 5 },
        { docId: "b", score: 4 },
      ],
      docs,
      { category: "Baleriny" },
    );
    expect(ranked.map((r) => r.docId)).toEqual(["b", "a"]);
    expect(ranked[0].score).toBe(6);
  });

  it("przy remisie wyżej dostępne produkty; pomija trafienia bez dokumentu", () => {
    const docs = new Map([
      ["gone", doc("gone", { availability: { "38": 0 } })],
      ["ok", doc("ok", { availability: { "38": 1 } })],
    ]);
    const ranked = rerankSearchResults(
      [
        { docId: "gone", score: 3 },
        { docId: "missing", score: 9 },
        { docId: "ok", score: 3 },
      ],
      docs,
      {},
    );
    expect(ranked.map((r) => r.docId)).toEqual(["ok", "gone"]);
  });
});
