import { describe, expect, it } from "vitest";
import type { AllegroOfferParameters } from "@/firebase/schemas/offersSchemas";
import {
  convertToAllegroDescription,
  normalizeAllegroParamName,
  removeDynamicSizeAndInsoleParameters,
  replaceVariablesInAllegroOfferDescription,
} from "@/helpers/allegroOffers";

describe("normalizeAllegroParamName", () => {
  it("usuwa diakrytyki i wielkość liter", () => {
    expect(normalizeAllegroParamName("  Długość wkładki ")).toBe("dlugosc wkladki");
  });
});

describe("removeDynamicSizeAndInsoleParameters", () => {
  it("usuwa rozmiar i długość wkładki (w tym wariant dziecięcy), zostawia resztę", () => {
    const params = [
      { name: "Rozmiar", values: ["38"] },
      { name: "Długość wkładki", values: ["24"] },
      { name: "Długość wkładki wew.", values: ["20"] },
      { name: "Kolor", values: ["czarny"] },
    ] as AllegroOfferParameters;
    expect(removeDynamicSizeAndInsoleParameters(params).map((p) => p.name)).toEqual([
      "Kolor",
    ]);
  });

  it("nie usuwa 'Rozmiar (new)' (dziecięcy)", () => {
    // BUG?: addMissingAllegroParameters dodaje dla dziecięcych "Rozmiar (new)", a tutaj
    // normalizacja daje "rozmiar (new)" !== "rozmiar", więc ten parametr przeżywa czyszczenie.
    const params = [{ name: "Rozmiar (new)", values: ["30"] }] as AllegroOfferParameters;
    expect(removeDynamicSizeAndInsoleParameters(params)).toHaveLength(1);
  });
});

describe("replaceVariablesInAllegroOfferDescription", () => {
  it("podmienia {rozmiar} i {długość wkładki} tylko w elementach TEXT", () => {
    const result = replaceVariablesInAllegroOfferDescription({
      description: {
        sections: [
          {
            items: [
              { type: "TEXT", content: "<p>r. {rozmiar}, wkładka {długość wkładki} cm</p>" },
              { type: "IMAGE", url: "https://example.invalid/{rozmiar}.jpg" },
            ],
          },
        ],
      },
      variableValues: { rozmiar: "38", "długość wkładki": "24" },
    });
    expect(result.sections[0].items[0]).toEqual({
      type: "TEXT",
      content: "<p>r. 38, wkładka 24 cm</p>",
    });
    expect(result.sections[0].items[1]).toEqual({
      type: "IMAGE",
      url: "https://example.invalid/{rozmiar}.jpg",
    });
  });

  it("brak wartości zmiennej daje pusty ciąg", () => {
    const result = replaceVariablesInAllegroOfferDescription({
      description: { sections: [{ items: [{ type: "TEXT", content: "r. {rozmiar}" }] }] },
      variableValues: {},
    });
    expect(result.sections[0].items[0]).toMatchObject({ content: "r. " });
  });
});

describe("convertToAllegroDescription", () => {
  const images = ["u1", "u2", "u-sizing"];

  it("mapuje tekst (strong -> b, bez <br>) i obrazy po indeksie 1-based oraz rozmiarówkę jako ostatni", async () => {
    const result = await convertToAllegroDescription(
      [
        {
          elementsTypes: ["text", "image"],
          elements: [
            { content: "<p>{rozmiarówka}</p><strong>x</strong><br/>" },
            { image: "2" },
          ],
        },
        { elementsTypes: ["image"], elements: [{ image: "rozmiarówka" }] },
      ] as never,
      images,
      { rozmiarówka: "TABELA" },
    );
    expect(result.sections).toEqual([
      {
        items: [
          { type: "TEXT", content: "TABELA<b>x</b>" },
          { type: "IMAGE", url: "u2" },
        ],
      },
      { items: [{ type: "IMAGE", url: "u-sizing" }] },
    ]);
  });

  it("pomija puste teksty", async () => {
    const result = await convertToAllegroDescription(
      [{ elementsTypes: ["text"], elements: [{ content: "<br>" }] }] as never,
      images,
      {},
    );
    expect(result.sections).toEqual([{ items: [] }]);
  });
});
