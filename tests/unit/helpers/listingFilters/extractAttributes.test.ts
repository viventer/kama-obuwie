import { describe, expect, it } from "vitest";
import {
  extractListingFilterAttributes,
  getListingColorFromOptionalParameters,
} from "@/helpers/listingFilters/extractAttributes";

describe("extractListingFilterAttributes", () => {
  it("wyciąga materiał i zapięcie z required/optional oraz znormalizowany kolor", () => {
    expect(
      extractListingFilterAttributes({
        color: "Black",
        parameters: {
          required: { "Materiał zewnętrzny": ["skóra", "tkanina"] },
          optional: { "Rodzaj zapięcia": "sznurowane" },
        },
      }),
    ).toEqual({
      color: "czarny",
      externalMaterial: ["skóra", "tkanina"],
      fastening: ["sznurowane"],
    });
  });

  it("odfiltrowuje wartości śmieciowe ('bez', 'inna') i boolean", () => {
    expect(
      extractListingFilterAttributes({
        parameters: {
          required: { Materiał: ["inna", "skóra"] },
          optional: { Zapięcie: "bez zapięcia" },
        },
      }),
    ).toEqual({ externalMaterial: ["skóra"] });
  });

  it("brak jakichkolwiek atrybutów to undefined", () => {
    expect(extractListingFilterAttributes({ parameters: { required: {}, optional: {} } })).toBeUndefined();
    expect(extractListingFilterAttributes({ color: "nieznany" })).toBeUndefined();
  });
});

describe("getListingColorFromOptionalParameters", () => {
  it("czyta Kolor z parameters.optional (bez względu na wielkość liter klucza)", () => {
    expect(
      getListingColorFromOptionalParameters({ required: {}, optional: { Kolor: "Grey" } }),
    ).toBe("szary");
    expect(getListingColorFromOptionalParameters({ required: {}, optional: {} })).toBeUndefined();
  });
});
