import { describe, expect, it } from "vitest";
import { addMissingAllegroParameters } from "@/components/adminPanel/assortment/helpers/allegroParameters";

describe("addMissingAllegroParameters", () => {
  const base = [{ name: "Marka", values: ["Nike"] }] as never;

  it("adult footwear gets size, insole length, colour, manufacturer code and additional colour 'brak'", () => {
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
      { name: "Kolor dodatkowy", values: ["brak"] },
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
});
