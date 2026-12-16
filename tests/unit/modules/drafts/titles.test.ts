import { describe, expect, it } from "vitest";
import {
  asksForBrand,
  asksForColor,
  selectTitlePhotos,
  type TitlesInput,
  titleLengths,
  titlesOutput,
  usableTitles,
} from "@/modules/drafts/titlesProposal";

/** No lower limit of 60 here, so a row shows one rule with a short title. */
const INPUT: TitlesInput = {
  category: "Botki damskie",
  brand: "Torven",
  mentionBrand: false,
  color: "czarny",
  mentionColor: true,
  facts: [],
  patternTitle: null,
  similarTitles: [],
  minLength: 12,
  maxLength: 69,
  instruction: null,
  earlierInstructions: [],
  images: [],
};

const fact = (name: string, value: string) => ({ name, value });
const ofLength = (length: number) =>
  "BOTKI DAMSKIE ".padEnd(length, "Eleganckie ").replace(/ $/, "a");

const LEATHER = "Botki damskie skórzane na obcasie";
const ECO = fact("Materiał zewnętrzny", "skóra ekologiczna");

/** One row for every row of the table in spec §5. `out` lists what stays. */
const RULES: {
  in: string[];
  out?: string[];
  with?: Partial<TitlesInput>;
}[] = [
  // Length and words.
  { in: [ofLength(59)], with: { minLength: 60 }, out: [] },
  { in: [ofLength(60), ofLength(69)], with: { minLength: 60 } },
  { in: [ofLength(70)], out: [] },
  { in: ["Botki zimowe"], out: [] },
  // Characters.
  { in: ["Botki damskie czarne-białe, na obcasie / klocku & platformie."] },
  {
    in: [
      "Botki damskie obcas 7",
      "Botki damskie na lato!",
      "Botki damskie créme brulee",
      "Botki damskie ❤ na lato",
    ],
    out: [],
  },
  { in: ["Botki damskie 4F zimowe"], with: { brand: "4F" }, out: [] },
  {
    in: ["Botki damskie 4F zimowe"],
    with: { brand: "4F", mentionBrand: true },
  },
  // Advertising and price.
  {
    in: [
      "Tanie botki damskie",
      "Najtańsze botki damskie",
      "Botki damskie okazja",
      "Botki damskie Nowość",
      "Botki damskie promocja",
      "Botki damskie wyprzedaż",
      "Botki damskie przecena",
      "Botki damskie rabat",
      "Botki damskie gratis",
      "Botki damskie HIT lata",
      "Botki damskie sto zł",
      "Bestseller botki damskie",
      "Botki damskie super cena",
      "Botki damskie darmowa dostawa",
    ],
    out: [],
  },
  { in: ["Botki damskie hitowe złote"] },
  // Brand.
  { in: ["Botki damskie torven czarne"], out: [] },
  {
    in: ["Botki damskie Torven czarne"],
    with: { mentionBrand: true },
  },
  // Features need a source.
  {
    in: [
      LEATHER,
      "Botki damskie zamszowe czarne",
      "Botki damskie nubuk czarne",
      "Botki damskie wodoodporne czarne",
      "Botki damskie wodoszczelne czarne",
      "Botki damskie nieprzemakalne czarne",
      "Botki damskie ocieplane czarne",
      "Botki damskie polskie czarne",
      "Botki damskie zdrowotne czarne",
      "Botki damskie ortopedyczne czarne",
      "Botki damskie antypoślizgowe czarne",
    ],
    out: [],
  },
  {
    in: [LEATHER],
    with: { facts: [fact("Materiał zewnętrzny", "skóra naturalna")] },
  },
  {
    in: ["Botki damskie ocieplane czarne"],
    with: { patternTitle: "Botki damskie ocieplane białe" },
  },
  {
    in: ["Botki damskie wodoodporne czarne"],
    with: { instruction: "Dopisz, że są wodoodporne." },
  },
  {
    in: ["Botki damskie wodoodporne czarne", "Botki damskie ocieplane czarne"],
    with: {
      facts: [fact("Wodoodporność", "nie"), fact("Ocieplenie", "brak")],
    },
    out: [],
  },
  {
    in: ["Botki damskie ocieplane czarne"],
    with: {
      facts: [fact("Cechy", "nieocieplane")],
      similarTitles: ["Botki damskie ocieplane białe"],
      instruction: "Druga, ale bez słowa ocieplane.",
    },
    out: [],
  },
  { in: ["Botki damskie anty-poslizgowe czarne"], out: [] },
  {
    in: ["Botki damskie nubuk czarne"],
    with: { facts: [fact("Materiał zewnętrzny", "nubuk")] },
  },
  // A correction of a correction remembers the first one, until the person takes it back.
  {
    in: ["Botki damskie wodoodporne czarne"],
    with: {
      instruction: "Krócej.",
      earlierInstructions: ["Dopisz, że są wodoodporne."],
    },
  },
  {
    in: ["Botki damskie wodoodporne czarne"],
    with: {
      instruction: "Usuń słowo wodoodporne.",
      earlierInstructions: ["Dopisz, że są wodoodporne."],
    },
    out: [],
  },
  // Ecological leather is not leather.
  { in: [LEATHER], with: { facts: [ECO] }, out: [] },
  {
    in: ["Botki damskie ze skóry naturalnej", "Botki z naturalnej skóry"],
    with: { facts: [ECO] },
    out: [],
  },
  { in: ["Botki damskie ze skóry ekologicznej"], with: { facts: [ECO] } },
  { in: ["Botki damskie skóra czarne"], with: { facts: [ECO] }, out: [] },
  {
    in: [LEATHER],
    with: { facts: [ECO, fact("Materiał wkładki", "skóra naturalna")] },
  },
  {
    in: [LEATHER],
    with: { facts: [ECO], patternTitle: LEATHER },
    out: [],
  },
  {
    in: [LEATHER],
    with: { facts: [ECO], instruction: "Napisz, że są skórzane." },
  },
  {
    in: [LEATHER],
    with: { facts: [ECO], instruction: "Usuń słowo skórzane, dodaj zimowe." },
    out: [],
  },
  // Repeated, also with other letters; the spaces go first.
  {
    in: ["  Botki damskie   na lato ", "BOTKI DAMSKIE NA LATO"],
    out: ["Botki damskie na lato"],
  },
];

const table = (size: string) => ({
  allegroId: "table",
  insoleLengths: [{ size, insoleLength: 23 }],
});

describe("AI titles", () => {
  it("keeps only the titles that follow every rule (K1, K3, K4, K7)", () => {
    expect(
      RULES.map((row) => usableTitles(row.in, { ...INPUT, ...row.with })),
    ).toEqual(RULES.map((row) => row.out ?? row.in));
  });

  it("lets a person ask for the brand or a rare color", () => {
    const asked = [
      "Dodaj markę.",
      "dopisz Torven",
      "dodaj bordowe",
      "Bez marki i koloru.",
      "Krócej.",
    ];
    expect(
      asked.map((text) => [
        asksForBrand([text], "Torven"),
        asksForColor([text], "bordowy"),
      ]),
    ).toEqual([
      [true, false],
      [true, false],
      [false, true],
      [false, false],
      [false, false],
    ]);
  });

  it("saves the first three good titles (K1)", () => {
    const titles = ["Tanie botki damskie", ..."abcd"].map((title) =>
      title.length === 1 ? `Botki damskie ${title}` : title,
    );
    expect(titlesOutput(INPUT).parse({ titles })).toEqual({
      titles: ["Botki damskie a", "Botki damskie b", "Botki damskie c"],
    });
  });

  it("asks for 60-69 characters, fewer when the sizes leave less room, and only the minimum in a correction (K2)", () => {
    expect([
      titleLengths(table("36-37"), { isFix: false }),
      titleLengths(table("36 i 1/3 EU"), { isFix: false }),
      titleLengths(table("36-37"), { isFix: true }),
      titleLengths(null, { isFix: false }),
    ]).toEqual([
      { minLength: 60, maxLength: 69 },
      { minLength: 60, maxLength: 63 },
      { minLength: 12, maxLength: 69 },
      { minLength: 60, maxLength: 69 },
    ]);
  });

  it("sends the previews of the first two photos not made by AI (K16)", () => {
    const photo = (
      thumbPath: string,
      change: { state?: "uploading" | "ready"; ai?: boolean } = {},
    ) => ({
      thumbPath,
      state: change.state ?? ("ready" as const),
      ...(change.ai
        ? { ai: { kind: "thumb" as const, format: "square" as const } }
        : {}),
    });
    const photos = new Map(
      [
        photo("ai", { ai: true }),
        photo("uploading", { state: "uploading" }),
        photo("first"),
        photo("second"),
        photo("third"),
      ].map((item) => [item.thumbPath, item]),
    );
    expect(
      selectTitlePhotos({ photoIds: ["gone", ...photos.keys()] }, photos),
    ).toEqual(["first", "second"]);
  });
});
