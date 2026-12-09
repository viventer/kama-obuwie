import { describe, expect, it } from "vitest";
import {
  buildExternalId,
  cleanOldExternalId,
  parseExternalId,
} from "@/helpers/externalId";

describe("parseExternalId", () => {
  it("wyciąga SKU i pojedynczy rozmiar", () => {
    expect(parseExternalId("Nike AM90 czarny [AB3Cr38]")).toEqual({
      signature: "Nike AM90 czarny",
      SKU: "AB3C",
      size: "38",
    });
  });

  it("obsługuje rozmiar zakresowy", () => {
    expect(parseExternalId("Adidas X biały [6GYSr34-35]")).toEqual({
      signature: "Adidas X biały",
      SKU: "6GYS",
      size: "34-35",
    });
  });

  it("SKU bez rozmiaru (akcesoria)", () => {
    expect(parseExternalId("Skarpety x [ABCD]")).toEqual({
      signature: "Skarpety x",
      SKU: "ABCD",
      size: null,
    });
  });

  it("przy wielu znacznikach bierze ostatni, a usuwa wszystkie", () => {
    expect(parseExternalId("Sig [AAAAr36] [BBBBr37]")).toEqual({
      signature: "Sig",
      SKU: "BBBB",
      size: "37",
    });
  });

  it("legacy externalId bez znacznika zwraca całość jako podpis", () => {
    expect(parseExternalId("Nike AM90 czarny AL1r38")).toEqual({
      signature: "Nike AM90 czarny AL1r38",
      SKU: null,
      size: null,
    });
  });

  it("odrzuca znaczniki spoza alfabetu base32 (0, 1, O, I)", () => {
    expect(parseExternalId("X [A0B1r38]").SKU).toBeNull();
  });

  it("puste wejście nie rzuca", () => {
    expect(parseExternalId("")).toEqual({ signature: "", SKU: null, size: null });
  });
});

describe("buildExternalId", () => {
  it("składa podpis, SKU i rozmiar", () => {
    expect(buildExternalId({ signature: "Nike AM90", SKU: "AB3C", size: "38" })).toBe(
      "Nike AM90 [AB3Cr38]",
    );
  });

  it("pomija rozmiar dla ofert bez rozmiaru", () => {
    expect(buildExternalId({ signature: " Skarpety ", SKU: "ABCD" })).toBe(
      "Skarpety [ABCD]",
    );
  });

  it("jest odwracalny przez parseExternalId", () => {
    const built = buildExternalId({ signature: "Marka X kolor", SKU: "KM2P", size: "34-35" });
    expect(parseExternalId(built)).toEqual({
      signature: "Marka X kolor",
      SKU: "KM2P",
      size: "34-35",
    });
  });
});

describe("cleanOldExternalId", () => {
  it("usuwa sufiks kanału i rozmiaru", () => {
    expect(cleanOldExternalId("Nike AM90 czarny AL1r38")).toBe("Nike AM90 czarny");
    expect(cleanOldExternalId("Nike AM90 czarny AL2r34-35")).toBe("Nike AM90 czarny");
  });

  it("usuwa sam sufiks rozmiaru", () => {
    expect(cleanOldExternalId("Nike AM90 czarny r32")).toBe("Nike AM90 czarny");
  });

  it("zostawia podpis bez sufiksu i obsługuje puste wartości", () => {
    expect(cleanOldExternalId("Nike AM90 czarny")).toBe("Nike AM90 czarny");
    expect(cleanOldExternalId(null)).toBe("");
    expect(cleanOldExternalId("   ")).toBe("");
  });
});
