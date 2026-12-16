import { expect, it } from "vitest";
import {
  findPublicationProblems,
  type PublicationData,
} from "@/modules/offers/publicationProblems";

const [BLACK, SAND] = ["czarny", "piaskowy"];

const photos = (color: string, count: number) =>
  Array.from({ length: count }, (_, n) => ({
    colorVariantName: color,
    filePath: `${color}-${n}.jpg`,
  }));
const picture = (image: string) => ({
  elementsTypes: ["image" as const],
  elements: [{ image }] as [{ image: string }],
});
const stock = (small: string, large: string) => ({
  "38": { value: small },
  "36-37": { value: large },
});
/** The longest size is "36-37", so a title has 75 - 5 - 1 = 69 characters. */
const titleOf = (length: number) => "Buty Marka ".padEnd(length, "x");

const ready: PublicationData = {
  product: {
    colorVariants: [{ color: BLACK }, { color: "beżowy", shade: SAND }],
    editedPhotos: [...photos(BLACK, 3), ...photos(SAND, 2)],
    description: [picture("2"), picture("rozmiarówka")],
  },
  sizingTable: {
    allegroId: "table-1",
    insoleLengths: [
      { size: "38", insoleLength: 24 },
      { size: "36-37", insoleLength: 23 },
    ],
  },
  availability: { [BLACK]: stock("0", "1"), [SAND]: stock("0", "0") },
  title: { [BLACK]: titleOf(69), [SAND]: "Buty Marka piaskowe" },
  saleTerms: {
    sellingPrices: { AL1: "219.00" },
    shippingRates: { AL1: { allegroId: "rates-1" } },
    returnPolicy: { AL1: "return-1" },
    impliedWarranty: { AL1: "implied-1" },
  },
};
const { product, sizingTable, availability, title, saleTerms } = ready;

it("finds everything that stops a publication, and nothing in a ready model", () => {
  const cases: [string, Partial<PublicationData>, string[]][] = [
    ["ready", {}, []],
    [
      "two colors with one name",
      {
        product: {
          ...product,
          colorVariants: [
            { color: BLACK },
            { color: "beżowy", shade: SAND },
            { color: "biały", shade: SAND },
          ],
        },
      },
      ["colors: Dwa kolory mają tę samą nazwę: piaskowy."],
    ],
    [
      "a color without photos",
      { product: { ...product, editedPhotos: photos(BLACK, 3) } },
      ["photos: Brak zdjęć koloru piaskowy."],
    ],
    [
      "a photo number that one color does not have",
      { product: { ...product, description: [picture("3")] } },
      ["description: Opis używa zdjęcia 3, a kolor piaskowy ma ich 2."],
    ],
    [
      "a place without a photo",
      { product: { ...product, description: [picture("")] } },
      ["description: W opisie jest miejsce bez wybranego zdjęcia."],
    ],
    [
      "no stock in any color",
      {
        availability: { [BLACK]: stock("0", "0"), [SAND]: stock("0", "0") },
      },
      ["availability: Co najmniej jeden rozmiar musi mieć stan większy niż 0."],
    ],
    [
      "a size without a number",
      { availability: { ...availability, [SAND]: stock("", "0") } },
      ["availability: Wpisz liczbę par: piaskowy, rozmiar 38."],
    ],
    [
      "no sizing table",
      { sizingTable: null },
      ["sizingTable: Brak tabeli rozmiarów."],
    ],
    [
      "an empty sizing table",
      { sizingTable: { allegroId: "table-1", insoleLengths: [] } },
      ["sizingTable: Tabela rozmiarów jest pusta."],
    ],
    [
      "a sizing table that Allegro does not have",
      { sizingTable: { insoleLengths: sizingTable?.insoleLengths ?? [] } },
      [
        "sizingTable: Tabeli rozmiarów nie ma na Allegro. Otwórz ją i zapisz ponownie.",
      ],
    ],
    [
      "a title too long with the longest size",
      { title: { ...title, [BLACK]: titleOf(70) } },
      [
        "title: Tytuł koloru czarny jest za długi: 70 znaków, z rozmiarem zmieści się 69.",
      ],
    ],
    [
      "a title of two words",
      { title: { ...title, [SAND]: "Buty piaskowe " } },
      ["title: Tytuł koloru piaskowy musi mieć co najmniej 3 słowa."],
    ],
    [
      "a missing sale term",
      { saleTerms: { ...saleTerms, returnPolicy: {} } },
      ["saleTerms: Brak polityki zwrotów dla kanału AL1."],
    ],
  ];

  const found = cases.map(([name, change]) => [
    name,
    findPublicationProblems({ ...ready, ...change }).map(
      ({ field, message }) => `${field}: ${message}`,
    ),
  ]);
  expect(found).toEqual(cases.map(([name, , problems]) => [name, problems]));
});
