import { describe, expect, it } from "vitest";
import {
  expandQueryWithSynonyms,
  getSynonymTagsForText,
} from "@/lib/search/synonyms";

describe("expandQueryWithSynonyms", () => {
  it("dodaje synonimy w obie strony (kanoniczny <-> wariant)", () => {
    const fromCanonical = expandQueryWithSynonyms("baleriny").split(" ");
    expect(fromCanonical).toEqual(expect.arrayContaining(["baleriny", "balerinki", "baletki"]));

    const fromVariant = expandQueryWithSynonyms("adidasy").split(" ");
    expect(fromVariant).toEqual(expect.arrayContaining(["adidasy", "sportowe", "sneakersy"]));
  });

  it("ignoruje diakrytyki i wielkość liter przy dopasowaniu", () => {
    expect(expandQueryWithSynonyms("PÓŁBUTY").split(" ")).toContain("oxfordy");
  });

  it("zachowuje oryginalne słowa i nie rusza nieznanych", () => {
    expect(expandQueryWithSynonyms("nike air")).toBe("nike air");
    expect(expandQueryWithSynonyms("czarne baleriny").split(" ")).toContain("czarne");
  });

  it("pusty query zwraca bez zmian", () => {
    expect(expandQueryWithSynonyms("  ")).toBe("  ");
  });
});

describe("getSynonymTagsForText", () => {
  it("zbiera znormalizowane tagi z tokenów oddzielonych spacją, przecinkiem, / | -", () => {
    const tags = getSynonymTagsForText(["Kozaki, nike/air"]);
    expect(tags).toEqual(expect.arrayContaining(["kozaki", "oficerki", "kowbojki"]));
  });

  it("brak synonimów to pusta lista", () => {
    expect(getSynonymTagsForText(["nike air max"])).toEqual([]);
  });
});
