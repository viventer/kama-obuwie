import { describe, expect, it } from "vitest";
import {
  extractSearchIntent,
  rerankSearchResults,
} from "@/modules/storefront/search/ranking";
import type {
  FacetLexicon,
  SearchDoc,
} from "@/modules/storefront/search/types";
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
  it("recognizes category, colour, material and multi-word phrases regardless of case", () => {
    expect({
      mixed: extractSearchIntent("Czarne BALERINY Skóra", lexicon),
      longerMatch: extractSearchIntent("buty sportowe", lexicon),
      fastening: extractSearchIntent("buty na rzep", lexicon),
      unknown: extractSearchIntent("nike air", lexicon),
    }).toEqual({
      mixed: { category: "Baleriny", color: "czarny", material: "skóra" },
      longerMatch: { category: "Buty sportowe" },
      fastening: { fastening: "rzep" },
      unknown: {},
    });
  });
});

describe("rerankSearchResults", () => {
  it("lifts documents matching the intent above a higher text score", () => {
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
    expect(ranked.map((r) => [r.docId, r.score])).toEqual([
      ["b", 6],
      ["a", 5],
    ]);
  });

  it("on a tie puts available products first and skips hits without a document", () => {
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
