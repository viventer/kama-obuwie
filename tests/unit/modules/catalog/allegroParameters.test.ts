import { describe, expect, it } from "vitest";
import {
  addMissingAllegroParameters,
  formatAllegroProductParameters,
} from "@/modules/offers/server/allegro/parameters";

describe("addMissingAllegroParameters", () => {
  const base = [{ name: "Marka", values: ["Nike"] }] as never;

  it("adult footwear gets size, insole length, colour and manufacturer code, without an empty additional colour", () => {
    const result = addMissingAllegroParameters(
      base,
      "obuwie damskie",
      { size: "38", insoleLength: 24.5 },
      { color: "czarny" },
      "AM90",
    );
    expect(result).toEqual([
      { name: "Marka", values: ["Nike"] },
      { name: "Rozmiar", values: ["38"] },
      { name: "Długość wkładki", values: ["24.5"] },
      { name: "Kolor", values: ["czarny"] },
      { name: "Kod producenta", values: ["AM90 czarny"] },
    ]);
  });

  it("kids' footwear uses different size parameter names", () => {
    const names = addMissingAllegroParameters(
      base,
      "obuwie dziecięce",
      { size: "30", insoleLength: 19 },
      { color: "różowy" },
      "K1",
    ).map((p) => p.name);
    expect(names).toContain("Rozmiar (new)");
    expect(names).toContain("Długość wkładki wew.");
  });

  it("adds shade and EAN when given; skips size without an insole", () => {
    const result = addMissingAllegroParameters(
      [],
      "obuwie męskie",
      null,
      { color: "szary", shade: "grafitowy", additionalColor: "biały" },
      "X1",
      "5901234567890",
    );
    expect(result.map((p) => p.name)).toEqual([
      "Kolor",
      "Kod producenta",
      "Odcień",
      "Kolor dodatkowy",
      "EAN (GTIN)",
    ]);
    expect(result[1].values).toEqual(["X1 grafitowy-biały"]);
    expect(result.at(-1)?.values).toEqual(["5901234567890"]);
  });

  it("never fills an empty shade or additional colour with a placeholder", () => {
    const result = addMissingAllegroParameters(
      [],
      "obuwie męskie",
      null,
      { color: "czarny", shade: "", additionalColor: "" },
      "X1",
    );
    expect(result).toEqual([
      { name: "Kolor", values: ["czarny"] },
      { name: "Kod producenta", values: ["X1 czarny"] },
    ]);
  });
});

describe("formatAllegroProductParameters", () => {
  it("drops empty values and parameters the category does not have, keeps the given ones", () => {
    const result = formatAllegroProductParameters(
      {
        required: { Marka: "Nike", "Materiał zewnętrzny": "skóra naturalna" },
        optional: {
          Ocieplenie: "brak",
          Nosek: "",
          Zapięcie: [],
          Wzór: "gładki",
        },
      },
      ["marka", "materiał zewnętrzny", "ocieplenie", "nosek", "zapięcie"],
    );
    expect(result).toEqual([
      { name: "Marka", values: ["Nike"] },
      { name: "Materiał zewnętrzny", values: ["skóra naturalna"] },
      // A value the person chose from the Allegro list stays, also "brak".
      { name: "Ocieplenie", values: ["brak"] },
    ]);
  });
});
