import { describe, expect, it } from "vitest";
import {
  generateNumericSizeRange,
  getAllListingSizes,
  getVisibleListingSizeRange,
  hasSelectedSizes,
  isRangeSize,
  parseRangeSize,
} from "@/helpers/sizes";
import { listingProduct } from "../../fixtures/listing";

describe("rozmiary zakresowe", () => {
  it("rozpoznaje i parsuje zakres", () => {
    expect(isRangeSize("34-35")).toBe(true);
    expect(isRangeSize("38")).toBe(false);
    expect(parseRangeSize("34 - 35")).toEqual({ from: "34", to: "35" });
  });

  it("generateNumericSizeRange jest domknięty obustronnie", () => {
    expect(generateNumericSizeRange(36, 38)).toEqual(["36", "37", "38"]);
  });
});

describe("hasSelectedSizes", () => {
  it("liczy tylko rozmiary z dodatnim stanem", () => {
    expect(hasSelectedSizes(["38"], { "38": 0, "39": 2 })).toBe(false);
    expect(hasSelectedSizes(["39"], { "38": 0, "39": 2 })).toBe(true);
  });

  it("rozmiar zakresowy pasuje do obu krańców", () => {
    const availability = { "34-35": 1 };
    expect(hasSelectedSizes(["34"], availability)).toBe(true);
    expect(hasSelectedSizes(["35"], availability)).toBe(true);
    expect(hasSelectedSizes(["36"], availability)).toBe(false);
  });
});

describe("getAllListingSizes", () => {
  it("scala rozmiary, rozwija zakresy i sortuje numerycznie", () => {
    const sizes = getAllListingSizes([
      listingProduct({ availability: { "40": 1, "9": 0 } }),
      listingProduct({ availability: { "34-35": 1, "40": 3 } }),
    ]);
    expect(sizes).toEqual(["9", "34", "35", "40"]);
  });
});

describe("getVisibleListingSizeRange", () => {
  it("bez kategorii głównej lub dla nieznanej zwraca null", () => {
    expect(getVisibleListingSizeRange(undefined, ["38"])).toBeNull();
    expect(getVisibleListingSizeRange("akcesoria" as never, ["38"])).toBeNull();
  });

  it("damskie bez stanów to pełny zagwarantowany zakres 35-43", () => {
    const range = getVisibleListingSizeRange("obuwie damskie", []);
    expect(range?.[0]).toBe("35");
    expect(range?.at(-1)).toBe("43");
    expect(range).toHaveLength(9);
  });

  it("męskie rozszerza zakres o dostępne rozmiary, ale nie poza katalog", () => {
    const range = getVisibleListingSizeRange("obuwie męskie", ["38", "47", "60"]);
    expect(range?.[0]).toBe("38");
    expect(range?.at(-1)).toBe("47");
  });

  it("nie zwęża poniżej zagwarantowanego zakresu", () => {
    const range = getVisibleListingSizeRange("obuwie dziecięce", ["30"]);
    expect(range?.[0]).toBe("25");
    expect(range?.at(-1)).toBe("36");
  });
});
