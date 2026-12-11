import { describe, expect, it } from "vitest";
import {
  extractSizeFromTitle,
  removeSizeFromTitle,
} from "@/modules/catalog/titles";

describe("extractSizeFromTitle", () => {
  it("reads a trailing size or range and ignores a size in the middle", () => {
    expect({
      single: extractSizeFromTitle("Buty Nike czarne 38"),
      range: extractSizeFromTitle("Buty dziecięce 34-35"),
      middle: extractSizeFromTitle("Buty 38 czarne"),
      none: extractSizeFromTitle("Buty Nike"),
    }).toEqual({ single: "38", range: "34-35", middle: null, none: null });
  });
});

describe("removeSizeFromTitle", () => {
  it("strips a trailing size in every notation but keeps numbers from the middle", () => {
    const inputs = [
      "Buty Nike r. 38",
      "Buty Nike r. 33-34",
      "Buty Nike 38",
      "Buty Nike 35-36",
      "Buty Nike",
      "Air 90 Max",
    ];
    expect(inputs.map(removeSizeFromTitle)).toEqual([
      "Buty Nike",
      "Buty Nike",
      "Buty Nike",
      "Buty Nike",
      "Buty Nike",
      "Air 90 Max",
    ]);
  });
});
