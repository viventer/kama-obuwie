import { describe, expect, it } from "vitest";
import {
  legacyProductIdFromSignature,
  parseSignature,
} from "@/modules/offers/signature";

describe("parseSignature", () => {
  it("splits 'brand code colour', two parts are code and colour", () => {
    expect({
      full: parseSignature("Nike Air Max AM90 czarny"),
      noBrand: parseSignature("AM90 czarny"),
      single: parseSignature("samo"),
    }).toEqual({
      full: {
        brand: "Nike Air Max",
        manufacturerCode: "AM90",
        colorVariantName: "czarny",
      },
      noBrand: {
        brand: undefined,
        manufacturerCode: "AM90",
        colorVariantName: "czarny",
      },
      single: {},
    });
  });
});

describe("legacyProductIdFromSignature", () => {
  it("is a frozen hash that ignores whitespace differences", () => {
    // Frozen value: changing the algorithm would break links to legacy products.
    expect(legacyProductIdFromSignature("Nike Air 123 czarny")).toBe(
      "sig_c42a857645b0a15a02f4295e",
    );
    expect(legacyProductIdFromSignature("  Nike   Air 123  czarny ")).toBe(
      "sig_c42a857645b0a15a02f4295e",
    );
  });
});
