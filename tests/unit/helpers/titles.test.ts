import { describe, expect, it } from "vitest";
import { extractSizeFromTitle, removeSizeFromTitle } from "@/helpers/titles";

describe("extractSizeFromTitle", () => {
  it("rozpoznaje rozmiar pojedynczy i zakres na końcu", () => {
    expect(extractSizeFromTitle("Buty Nike czarne 38")).toBe("38");
    expect(extractSizeFromTitle("Buty dziecięce 34-35")).toBe("34-35");
  });

  it("zwraca null bez rozmiaru na końcu", () => {
    expect(extractSizeFromTitle("Buty 38 czarne")).toBeNull();
    expect(extractSizeFromTitle("Buty Nike")).toBeNull();
  });
});

describe("removeSizeFromTitle", () => {
  it.each([
    ["Buty Nike r. 38", "Buty Nike"],
    ["Buty Nike r. 33-34", "Buty Nike"],
    ["Buty Nike 38", "Buty Nike"],
    ["Buty Nike 35-36", "Buty Nike"],
    ["Buty Nike", "Buty Nike"],
  ])("%s -> %s", (input, expected) => {
    expect(removeSizeFromTitle(input)).toBe(expected);
  });

  it("nie usuwa liczb ze środka tytułu", () => {
    expect(removeSizeFromTitle("Air 90 Max")).toBe("Air 90 Max");
  });
});
