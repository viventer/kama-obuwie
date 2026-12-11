import { describe, expect, it } from "vitest";
import {
  extractListingFilterAttributes,
  getListingColorFromOptionalParameters,
} from "@/modules/storefront/listingFilters/extractAttributes";

describe("extractListingFilterAttributes", () => {
  it("extracts material and fastening from required/optional plus the normalized colour (also from optional Kolor)", () => {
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
    expect(
      getListingColorFromOptionalParameters({
        required: {},
        optional: { Kolor: "Grey" },
      }),
    ).toBe("szary");
  });

  it("drops junk values ('inna', 'bez zapięcia')", () => {
    expect(
      extractListingFilterAttributes({
        parameters: {
          required: { Materiał: ["inna", "skóra"] },
          optional: { Zapięcie: "bez zapięcia" },
        },
      }),
    ).toEqual({ externalMaterial: ["skóra"] });
  });
});
