import { describe, expect, it } from "vitest";
import { addMissingAllegroParameters } from "@/components/adminPanel/assortment/helpers/allegroParameters";
import { getColorVariantName } from "@/components/adminPanel/assortment/helpers/productsHelpers";

describe("getColorVariantName", () => {
  it("odcień ma pierwszeństwo przed kolorem; kolor dodatkowy po myślniku", () => {
    expect(getColorVariantName({ color: "czarny" })).toBe("czarny");
    expect(getColorVariantName({ color: "czarny", shade: "grafitowy" })).toBe("grafitowy");
    expect(getColorVariantName({ color: "czarny", additionalColor: "biały" })).toBe(
      "czarny-biały",
    );
  });
});

describe("addMissingAllegroParameters", () => {
  const base = [{ name: "Marka", values: ["Nike"] }] as never;

  it("obuwie dorosłych: Rozmiar, Długość wkładki, Kolor, Kod producenta, Kolor dodatkowy 'brak'", () => {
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

  it("obuwie dziecięce używa innych nazw parametrów rozmiaru", () => {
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

  it("dodaje odcień i EAN, gdy podane; pomija rozmiar bez wkładki", () => {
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
