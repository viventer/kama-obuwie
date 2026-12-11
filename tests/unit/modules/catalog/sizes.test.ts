import { describe, expect, it } from "vitest";
import {
  getVisibleListingSizeRange,
  hasSelectedSizes,
} from "@/modules/catalog/sizes";

describe("hasSelectedSizes", () => {
  it("counts only sizes in stock and matches a range size at both ends", () => {
    const stock = { "38": 0, "39": 2, "34-35": 1 };
    expect({
      soldOut: hasSelectedSizes(["38"], stock),
      inStock: hasSelectedSizes(["39"], stock),
      rangeStart: hasSelectedSizes(["34"], stock),
      rangeEnd: hasSelectedSizes(["35"], stock),
      outsideRange: hasSelectedSizes(["36"], stock),
    }).toEqual({
      soldOut: false,
      inStock: true,
      rangeStart: true,
      rangeEnd: true,
      outsideRange: false,
    });
  });
});

describe("getVisibleListingSizeRange", () => {
  it("guarantees the category range, extends it with stock but never past the catalog", () => {
    const edges = (range: string[] | null) =>
      range && [range[0], range.at(-1), range.length];
    expect({
      women: edges(getVisibleListingSizeRange("obuwie damskie", [])),
      menExtended: edges(
        getVisibleListingSizeRange("obuwie męskie", ["38", "47", "60"]),
      ),
      kidsNotNarrowed: edges(
        getVisibleListingSizeRange("obuwie dziecięce", ["30"]),
      ),
      noCategory: getVisibleListingSizeRange(undefined, ["38"]),
    }).toEqual({
      women: ["35", "43", 9],
      menExtended: ["38", "47", 10],
      kidsNotNarrowed: ["25", "36", 12],
      noCategory: null,
    });
  });
});
