import { describe, expect, it } from "vitest";
import { normalizeForSearch, processTerm } from "@/helpers/text";

describe("normalizeForSearch", () => {
  it("zmienia na małe litery i zdejmuje polskie znaki", () => {
    expect(normalizeForSearch("  ŁÓDŹ Żółć Gęślą Jaźń ")).toBe("lodz zolc gesla jazn");
  });

  it("zachowuje cyfry i spacje wewnątrz", () => {
    expect(normalizeForSearch("Air Max 90")).toBe("air max 90");
  });
});

describe("processTerm", () => {
  it("bez załadowanego stemmera tylko normalizuje; pusty ciąg daje pusty", () => {
    expect(processTerm("Śniegowce")).toBe("sniegowce");
    expect(processTerm("   ")).toBe("");
  });
});
