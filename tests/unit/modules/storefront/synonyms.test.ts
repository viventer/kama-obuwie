import { describe, expect, it } from "vitest";
import {
  expandQueryWithSynonyms,
  getSynonymTagsForText,
} from "@/modules/storefront/search/synonyms";

describe("expandQueryWithSynonyms", () => {
  it("adds synonyms both ways (canonical <-> variant), ignoring case and diacritics", () => {
    expect(expandQueryWithSynonyms("baleriny").split(" ")).toEqual(
      expect.arrayContaining(["baleriny", "balerinki", "baletki"]),
    );
    expect(expandQueryWithSynonyms("adidasy").split(" ")).toEqual(
      expect.arrayContaining(["adidasy", "sportowe", "sneakersy"]),
    );
    expect(expandQueryWithSynonyms("PÓŁBUTY").split(" ")).toContain("oxfordy");
  });
});

describe("getSynonymTagsForText", () => {
  it("collects normalized tags from tokens split by space, comma, / | -", () => {
    expect(getSynonymTagsForText(["Kozaki, nike/air"])).toEqual(
      expect.arrayContaining(["kozaki", "oficerki", "kowbojki"]),
    );
  });
});
