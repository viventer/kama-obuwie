import { describe, expect, it } from "vitest";
import {
  legacyProductIdFromSignature,
  normalizeSignature,
  parseSignature,
} from "@/helpers/signature";

describe("normalizeSignature", () => {
  it("zwija białe znaki i przycina brzegi", () => {
    expect(normalizeSignature("  Nike \t Air  123   czarny \n")).toBe(
      "Nike Air 123 czarny",
    );
  });
});

describe("parseSignature", () => {
  it("rozbija 'marka kod kolor'", () => {
    expect(parseSignature("Nike Air Max AM90 czarny")).toEqual({
      brand: "Nike Air Max",
      manufacturerCode: "AM90",
      colorVariantName: "czarny",
    });
  });

  it("dwa człony to kod i kolor bez marki", () => {
    expect(parseSignature("AM90 czarny")).toEqual({
      brand: undefined,
      manufacturerCode: "AM90",
      colorVariantName: "czarny",
    });
  });

  it("pusty lub jednoczłonowy podpis daje pusty wynik", () => {
    expect(parseSignature("")).toEqual({});
    expect(parseSignature("   ")).toEqual({});
    expect(parseSignature("samo")).toEqual({});
  });
});

describe("legacyProductIdFromSignature", () => {
  it("jest stabilny: sig_ + 24 znaki hex sha256 znormalizowanego podpisu", () => {
    const id = legacyProductIdFromSignature("Nike Air 123 czarny");
    // Zamrożona wartość: zmiana algorytmu zerwałaby powiązania ze starymi produktami.
    expect(id).toBe("sig_c42a857645b0a15a02f4295e");
    expect(id).toBe(legacyProductIdFromSignature("  Nike   Air 123  czarny "));
  });

  it("różne podpisy dają różne identyfikatory", () => {
    expect(legacyProductIdFromSignature("A 1 b")).not.toBe(
      legacyProductIdFromSignature("A 1 c"),
    );
  });

  it("pusty podpis nie ma identyfikatora", () => {
    expect(legacyProductIdFromSignature("  ")).toBeNull();
  });
});
