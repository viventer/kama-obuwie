import { describe, expect, it } from "vitest";
import {
  buildExternalId,
  cleanOldExternalId,
  parseExternalId,
} from "@/modules/offers/externalId";

describe("parseExternalId", () => {
  it("reads the SKU with a single size, a range and no size", () => {
    expect({
      single: parseExternalId("Nike AM90 czarny [AB3Cr38]"),
      range: parseExternalId("Adidas X biały [6GYSr34-35]"),
      noSize: parseExternalId("Skarpety x [ABCD]"),
    }).toEqual({
      single: { signature: "Nike AM90 czarny", SKU: "AB3C", size: "38" },
      range: { signature: "Adidas X biały", SKU: "6GYS", size: "34-35" },
      noSize: { signature: "Skarpety x", SKU: "ABCD", size: null },
    });
  });

  it("with several markers takes the last one and strips all of them", () => {
    expect(parseExternalId("Sig [AAAAr36] [BBBBr37]")).toEqual({
      signature: "Sig",
      SKU: "BBBB",
      size: "37",
    });
  });

  it("returns a legacy externalId without a marker whole as the signature", () => {
    expect(parseExternalId("Nike AM90 czarny AL1r38")).toEqual({
      signature: "Nike AM90 czarny AL1r38",
      SKU: null,
      size: null,
    });
  });
});

describe("buildExternalId", () => {
  it("round-trips through parseExternalId", () => {
    const built = buildExternalId({
      signature: "Marka X kolor",
      SKU: "KM2P",
      size: "34-35",
    });
    expect(built).toBe("Marka X kolor [KM2Pr34-35]");
    expect(parseExternalId(built)).toEqual({
      signature: "Marka X kolor",
      SKU: "KM2P",
      size: "34-35",
    });
  });
});

describe("cleanOldExternalId", () => {
  it("strips the legacy channel and size suffix", () => {
    expect({
      al1: cleanOldExternalId("Nike AM90 czarny AL1r38"),
      al2Range: cleanOldExternalId("Nike AM90 czarny AL2r34-35"),
      sizeOnly: cleanOldExternalId("Nike AM90 czarny r32"),
      clean: cleanOldExternalId("Nike AM90 czarny"),
      nullish: cleanOldExternalId(null),
    }).toEqual({
      al1: "Nike AM90 czarny",
      al2Range: "Nike AM90 czarny",
      sizeOnly: "Nike AM90 czarny",
      clean: "Nike AM90 czarny",
      nullish: "",
    });
  });
});
