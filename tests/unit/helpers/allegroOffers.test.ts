import { describe, expect, it } from "vitest";
import type { AllegroOfferParameters } from "@/firebase/schemas/offersSchemas";
import {
  convertToAllegroDescription,
  removeDynamicSizeAndInsoleParameters,
  replaceVariablesInAllegroOfferDescription,
} from "@/helpers/allegroOffers";

describe("removeDynamicSizeAndInsoleParameters", () => {
  it("removes size and insole length (incl. the kids' variant), keeps the rest", () => {
    const params = [
      { name: "Rozmiar", values: ["38"] },
      { name: "Długość wkładki", values: ["24"] },
      { name: "Długość wkładki wew.", values: ["20"] },
      { name: "Kolor", values: ["czarny"] },
    ] as AllegroOfferParameters;
    expect(
      removeDynamicSizeAndInsoleParameters(params).map((p) => p.name),
    ).toEqual(["Kolor"]);
  });
});

describe("replaceVariablesInAllegroOfferDescription", () => {
  it("replaces variables only in TEXT items; a missing value becomes empty", () => {
    const result = replaceVariablesInAllegroOfferDescription({
      description: {
        sections: [
          {
            items: [
              {
                type: "TEXT",
                content: "<p>r. {rozmiar}, wkładka {długość wkładki} cm</p>",
              },
              { type: "IMAGE", url: "https://example.invalid/{rozmiar}.jpg" },
            ],
          },
        ],
      },
      variableValues: { rozmiar: "38", "długość wkładki": "24" },
    });
    const missing = replaceVariablesInAllegroOfferDescription({
      description: {
        sections: [{ items: [{ type: "TEXT", content: "r. {rozmiar}" }] }],
      },
      variableValues: {},
    });
    expect(missing.sections[0].items[0]).toEqual({
      type: "TEXT",
      content: "r. ",
    });
    expect(result.sections[0].items).toEqual([
      { type: "TEXT", content: "<p>r. 38, wkładka 24 cm</p>" },
      { type: "IMAGE", url: "https://example.invalid/{rozmiar}.jpg" },
    ]);
  });
});

describe("convertToAllegroDescription", () => {
  it("maps text (strong -> b, no <br>), images by 1-based index and the size chart last; skips empty text", async () => {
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
        { elementsTypes: ["text"], elements: [{ content: "<br>" }] },
      ] as never,
      ["u1", "u2", "u-sizing"],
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
      { items: [] },
    ]);
  });
});
