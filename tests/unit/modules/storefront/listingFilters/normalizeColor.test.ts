import { describe, expect, it } from "vitest";
import { normalizeColorForFilter } from "@/modules/storefront/listingFilters/normalizeColor";

describe("normalizeColorForFilter", () => {
  it("maps spellings, compound and modified colours to a base colour, unknown to undefined", () => {
    const inputs = [
      "Black",
      "CZARNA",
      "granat",
      "brązowe",
      "czarny/biały",
      "light blue",
      "kolorowy xyz",
      "",
    ];
    expect(
      Object.fromEntries(
        inputs.map((raw) => [raw, normalizeColorForFilter(raw)]),
      ),
    ).toEqual({
      Black: "czarny",
      CZARNA: "czarny",
      granat: "granatowy",
      brązowe: "brązowy",
      "czarny/biały": "czarny",
      "light blue": "niebieski",
      "kolorowy xyz": undefined,
      "": undefined,
    });
  });
});
