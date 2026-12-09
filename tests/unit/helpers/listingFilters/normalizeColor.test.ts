import { describe, expect, it } from "vitest";
import { normalizeColorForFilter } from "@/helpers/listingFilters/normalizeColor";

describe("normalizeColorForFilter", () => {
  it.each([
    ["Black", "czarny"],
    ["CZARNA", "czarny"],
    ["granat", "granatowy"],
    ["brązowe", "brązowy"],
    ["żółty", "żółty"],
  ])("%s -> %s", (raw, expected) => {
    expect(normalizeColorForFilter(raw)).toBe(expected);
  });

  it("w kolorze złożonym bierze pierwszy człon przed '/' i pierwszy rozpoznany token", () => {
    expect(normalizeColorForFilter("czarny/biały")).toBe("czarny");
    expect(normalizeColorForFilter("ciemny-niebieski")).toBeDefined();
  });

  it("pomija modyfikatory (np. 'light') i zwraca kolor bazowy", () => {
    expect(normalizeColorForFilter("light blue")).toBe("niebieski");
  });

  it("nieznany lub pusty kolor to undefined", () => {
    expect(normalizeColorForFilter("kolorowy xyz")).toBeUndefined();
    expect(normalizeColorForFilter("")).toBeUndefined();
    expect(normalizeColorForFilter(undefined)).toBeUndefined();
  });
});
