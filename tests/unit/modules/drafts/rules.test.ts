import { describe, expect, it } from "vitest";
import type { DescriptionRow } from "@/modules/catalog/schemas";
import {
  type ColorFields,
  findOtherColorName,
  repeatedColorNames,
} from "@/modules/drafts/colors";
import {
  initialDescription,
  missingPhotoNumbers,
  SPECIFICATION_START,
  sectionsOf,
  sectionText,
} from "@/modules/drafts/description";
import { modelKey } from "@/modules/drafts/modelKey";
import { changedParameters } from "@/modules/drafts/parameters";
import { groupShots } from "@/modules/drafts/photoGroups";
import type { DraftSection } from "@/modules/drafts/schemas";
import { draftPrices, titleLimit } from "@/modules/drafts/stages";

const color = (
  name: string,
  shade?: string,
  additionalColor?: string,
): ColorFields => ({ color: name, shade, additionalColor });

describe("groupShots", () => {
  it("starts a group after a break longer than 3 minutes, whatever the order of the files", () => {
    const at = (time: string) => ({
      takenAt: `2026-12-16T${time}Z`,
      appearance: null,
    });
    const groups = groupShots([
      at("10:03:00"), // exactly 3 minutes after the previous one
      at("10:00:00"),
      at("10:06:01"),
      at("10:07:00"),
    ]);
    expect(groups).toEqual([
      [at("10:00:00"), at("10:03:00")],
      [at("10:06:01"), at("10:07:00")],
    ]);
  });

  it("starts a group where the shoe changes, but not at a single unlike shot", () => {
    // Every look has all its colors in one place of the histogram, so two looks have nothing in common.
    const look = (place: number) =>
      Array.from({ length: 128 }, (_, index) => (index === place ? 1 : 0));
    const [white, whiteSole, navy, navySole] = [0, 1, 2, 3].map(look);
    const shots = [white, white, whiteSole, white, navy, navySole, navy].map(
      (appearance, index) => ({
        name: String(index),
        takenAt: `2026-12-17T16:11:${10 + index * 10}Z`,
        appearance,
      }),
    );
    expect(
      groupShots(shots).map((group) => group.map(({ name }) => name)),
    ).toEqual([
      ["0", "1", "2", "3"],
      ["4", "5", "6"],
    ]);
  });
});

describe("modelKey", () => {
  it.each([
    [
      "spaces, hyphens and case",
      ["Torven", "TR-90"],
      ["torven", "tr 90"],
      true,
    ],
    ["other dashes", ["Torven", "TR–90"], ["TORVEN", "TR90"], true],
    ["another code", ["Torven", "TR-90"], ["Torven", "TR-91"], false],
    ["another brand", ["Torven", "90"], ["Lavora", "90"], false],
    ["the border of the brand", ["AB", "C1"], ["A", "BC1"], false],
  ] as const)("%s", (_name, [brandA, codeA], [brandB, codeB], same) => {
    expect(modelKey(brandA, codeA) === modelKey(brandB, codeB)).toBe(same);
  });

  it("needs a code, but not a brand", () => {
    const noBrand = modelKey("", "TR-90");
    expect([
      modelKey("Torven", ""),
      modelKey("Torven", " - "),
      noBrand !== null && noBrand === modelKey("", "tr 90"),
      noBrand === modelKey("Torven", "TR-90"),
    ]).toEqual([null, null, true, false]);
  });
});

describe("repeatedColorNames", () => {
  it("finds colors that offers could not tell apart", () => {
    expect(
      repeatedColorNames([
        color("beżowy", "kremowy"),
        color("biały", "kremowy"),
        color("biały"),
        color("biały", undefined, "srebrny"),
        color(""),
        color(""),
      ]),
    ).toEqual(["kremowy"]);
  });
});

describe("findOtherColorName", () => {
  it.each([
    ["Sneakersy damskie białe", color("czarny"), color("biały"), "biały"],
    [
      "Botki w niebieskim odcieniu",
      color("czarny"),
      color("niebieski"),
      "niebieski",
    ],
    ["Biało-czarne trampki", color("czarny"), color("biały"), "biały"],
    [
      "Klapki w ciemnym brązie",
      color("czarny"),
      color("brązowy", "ciemny brąz"),
      "ciemny brąz",
    ],
    ["Klapki ciemne", color("czarny"), color("brązowy", "ciemny brąz"), null],
    [
      "Sandały z zielenią",
      color("czarny"),
      color("zielony", "zieleń"),
      "zieleń",
    ],
    // "bez" and "białkowe" are not colors.
    ["Buty bez sznurowadeł", color("czarny"), color("beżowy", "beż"), null],
    ["Buty białkowe", color("czarny"), color("biały"), null],
    ["Botki w fiolecie", color("czarny"), color("fioletowy"), "fioletowy"],
    ["Botki w fiolecie", color("czarny"), color("różowy", "fiolet"), "fiolet"],
    // One value with two colors.
    ["Buty białe z czernią", color("biało-czarny"), color("biały"), null],
    // The own color, also when the other one shares its words.
    [
      "Sneakersy białe",
      color("biały"),
      color("biały", undefined, "srebrny"),
      null,
    ],
    ["Sneakersy czarne", color("czarny"), color("biały"), null],
    [
      "Buty, brak wad",
      color("czarny"),
      color("czarny", undefined, "brak"),
      null,
    ],
  ])("%s", (text, own, other, found) => {
    expect(findOtherColorName(text, own, [own, other])).toBe(found);
  });
});

describe("titleLimit", () => {
  it.each([
    ["no table", [], 72],
    ["short sizes", ["36", "37"], 72],
    ["the longest size counts", ["36", "36-37"], 69],
  ])("%s", (_name, sizes, limit) => {
    expect(titleLimit(sizes)).toBe(limit);
  });
});

describe("changedParameters", () => {
  const basis = {
    required: { Materiał: "skóra", Wysokość: 4 },
    optional: { Płeć: ["kobieta", "mężczyzna"], Nosek: "" },
    confirmed: true,
  };
  it.each([
    ["nothing", basis, []],
    ["no basis yet", undefined, []],
    [
      "order, an empty field and the required flag do not matter",
      {
        required: { Wysokość: 4, Płeć: ["mężczyzna", "kobieta"] },
        optional: { Materiał: "skóra", Zapięcie: [] },
      },
      [],
    ],
    [
      "changed, removed and added",
      {
        required: { Materiał: "tkanina", Wysokość: 4 },
        optional: { Nosek: "szpic" },
      },
      [
        { name: "Płeć", from: "kobieta, mężczyzna", to: "brak" },
        { name: "Nosek", from: "brak", to: "szpic" },
        { name: "Materiał", from: "skóra", to: "tkanina" },
      ],
    ],
  ])("%s", (_name, other, changes) => {
    expect(
      other ? changedParameters(basis, other) : changedParameters(other, basis),
    ).toEqual(changes);
  });

  it("does not count a parameter filled in before the first Gotowe", () => {
    const current = {
      required: { Materiał: "tkanina", Wysokość: 4 },
      optional: { ...basis.optional, Nosek: "szpic", Zapięcie: "rzep" },
    };
    expect(
      changedParameters({ ...basis, confirmed: false }, current).map(
        ({ name }) => name,
      ),
    ).toEqual(["Materiał"]);
  });
});

describe("description", () => {
  const section = (content: string): DraftSection => ({
    id: "s",
    kind: "text",
    row: {
      elementsTypes: ["image", "text"],
      elements: [{ image: "4" }, { content }],
    },
  });

  it("tells the rows that are there from the start from a written text", () => {
    expect(
      [
        "",
        "<p><br></p>",
        SPECIFICATION_START,
        // The editor changes tags and spaces.
        SPECIFICATION_START.replaceAll("strong>", "b>").replaceAll(
          ": ",
          ":&nbsp;",
        ),
        `${SPECIFICATION_START}<p>Nosek: szpic</p>`,
      ].map((content) => sectionText(section(content))),
    ).toEqual(["empty", "empty", "start", "start", "written"]);
  });

  it("starts with the title, three texts and the size guide, without photos", () => {
    const sections = initialDescription(() => "id");
    expect(
      sections.map(({ kind, promptId }) =>
        [kind, promptId, ""].join(" ").trim(),
      ),
    ).toEqual([
      "title",
      "text specification",
      "text advantages",
      "text sales",
      "size",
    ]);
    expect(missingPhotoNumbers(sections, 0)).toEqual([]);
  });

  it("recognises the fixed sections of a published description and changes no row", () => {
    const text = (content: string): DescriptionRow => ({
      elementsTypes: ["text"],
      elements: [{ content }],
    });
    const rows: DescriptionRow[] = [
      text("<h1>{tytuł oferty}</h1>"),
      text("<h1>{tytuł oferty}</h1><p>Nowość</p>"),
      {
        elementsTypes: ["image", "text"],
        elements: [{ image: "rozmiarówka" }, { content: "{rozmiarówka}" }],
      },
      text("<p>{rozmiarówka}</p>"),
      {
        elementsTypes: ["image", "text"],
        elements: [{ image: "2" }, { content: "<p>Lekkie.</p>" }],
      },
    ];
    const sections = sectionsOf(rows, () => "id");
    expect(sections.map(({ kind }) => kind)).toEqual([
      "title",
      "text",
      "size",
      "size",
      "text",
    ]);
    expect(sections.map(({ row }) => row)).toEqual(rows);
  });

  it("finds photo numbers a color does not have", () => {
    const sections = [section("a"), section("b")];
    expect(missingPhotoNumbers(sections, 4)).toEqual([]);
    expect(missingPhotoNumbers(sections, 3)).toEqual(["4"]);
  });
});

describe("draftPrices", () => {
  const draftWith = (
    purchasePrice: number | null,
    prices: { AL1?: string | null; DTC?: string | null },
  ) => ({
    basics: {
      purchasePrice,
      suggestedPrice: 120,
      sizingTableId: "table",
      stockPerColor: false,
      stock: {},
    },
    offerSettings: { prices, addToMerchantCenter: true },
  });

  it.each([
    [
      "purchase price × 2.73 for the shop and Allegro",
      50,
      {},
      ["134.99", "134.99"],
    ],
    ["follows a new purchase price", 60, {}, ["164.99", "164.99"]],
    ["keeps one changed by hand", 60, { AL1: "149.00" }, ["149.00", "164.99"]],
    ["keeps one cleared by hand", 60, { DTC: null }, ["164.99", null]],
    ["nothing without a purchase price", null, {}, [null, null]],
    ["nothing for a price too low", 0, {}, [null, null]],
  ] as const)("%s", (_, purchase, prices, [AL1, DTC]) => {
    expect(draftPrices(draftWith(purchase, prices))).toEqual({
      AL1,
      DTC,
      POS: "120",
    });
  });
});
