import { describe, expect, it } from "vitest";
import { parseProductDescription } from "@/modules/catalog/productInfo";
import {
  initialDescription,
  SPECIFICATION_START,
} from "@/modules/drafts/description";
import {
  autoSections,
  canRunAuto,
  type DescriptionVersion,
  descriptionSubjectKey,
  descriptionWarnings,
  parameterFacts,
  plainTextOf,
  refuseText,
  rewriteTextOf,
  sectionHtml,
  textOutput,
  unansweredQuestions,
} from "@/modules/drafts/descriptionProposal";
import type { DraftSection, ProductDraft } from "@/modules/drafts/schemas";

type Draft = Parameters<typeof descriptionWarnings>[1]["draft"];
type TextVersion = Parameters<typeof refuseText>[0];

const draftOf = (
  parameters: Draft["parameters"]["required"] = {},
  change: Partial<Draft> = {},
): Draft => ({
  parameters: { required: parameters, optional: {} },
  features: [],
  manufacturerCode: "TR-90",
  brand: "Torven",
  colors: [{ id: "c-black", color: "czarny", photoIds: [], title: "" }],
  ...change,
});

const ECO = { "Materiał zewnętrzny": "skóra ekologiczna" };

/** The rows of the table of warnings in spec §5, with what covers a word and what does not. */
const WARNINGS: {
  text: string;
  draft?: Draft;
  requests?: string[];
  currentText?: string;
  words: string[];
}[] = [
  // Features without a source.
  {
    text: "Skórzana cholewka, zamszowy przód, nubukowy tył.",
    words: ["Skórzana", "zamszowy", "nubukowy"],
  },
  {
    text: "Wełniane wnętrze, miękkie futerko i membrana.",
    words: ["Wełniane", "futerko", "membrana"],
  },
  {
    text: "Wodoodporne, nieprzemakalne i ocieplane.",
    words: ["Wodoodporne", "nieprzemakalne", "ocieplane"],
  },
  {
    text: "Antypoślizgowa podeszwa, polski producent.",
    words: ["Antypoślizgowa", "polski"],
  },
  {
    text: "Zdrowotna, ortopedyczna wkładka z certyfikatem.",
    words: ["Zdrowotna", "ortopedyczna", "certyfikatem"],
  },
  // What covers a word.
  {
    text: "Ocieplane botki.",
    draft: draftOf({ Ocieplenie: "tak" }),
    words: [],
  },
  { text: "Miękkie futerko.", draft: draftOf({ Wnętrze: "futro" }), words: [] },
  {
    text: "Antypoślizgowa podeszwa.",
    draft: draftOf({}, { features: ["antypoślizgowe"] }),
    words: [],
  },
  { text: "Podeszwa z membraną.", requests: ["Napisz o membranie"], words: [] },
  { text: "Ocieplane botki.", currentText: "<p>Ocieplane</p>", words: [] },
  // What does not.
  {
    text: "Ocieplane botki.",
    draft: draftOf({ Ocieplenie: "brak" }),
    words: ["Ocieplane"],
  },
  {
    text: "Ocieplane botki.",
    requests: ["Usuń słowo ocieplane"],
    words: ["Ocieplane"],
  },
  // Ecological leather is not leather.
  { text: "Skórzane botki.", draft: draftOf(ECO), words: ["Skórzane"] },
  {
    text: "Cholewka ze skóry naturalnej.",
    draft: draftOf(ECO),
    words: ["skóry naturalnej"],
  },
  { text: "Skorzane botki.", draft: draftOf(ECO), words: ["Skorzane"] },
  {
    text: "Wodoodporne botki.",
    draft: draftOf({}, { features: ["niewodoodporne"] }),
    words: ["Wodoodporne"],
  },
  { text: "Botki niewodoodporne.", words: [] },
  { text: "Miękki kożuszek otula stopy.", words: ["kożuszek"] },
  {
    text: "Kożuch w środku.",
    draft: draftOf({ "Materiał wewnętrzny": "kożuch" }),
    words: [],
  },
  {
    text: "Skóra ekologiczna chroni skórę stóp.",
    draft: draftOf(ECO),
    words: [],
  },
  {
    text: "Skórzane botki.",
    draft: draftOf({ ...ECO, Wkładka: "skóra naturalna" }),
    words: [],
  },
  // Answered questions cover like a request: "nie wiem" and "nie" do not.
  {
    text: "Antypoślizgowa, wodoodporne i ocieplane.",
    draft: draftOf(
      {},
      {
        descriptionFacts: [
          { topic: "Antypoślizgowa podeszwa", answer: "tak" },
          { topic: "Wodoodporność", answer: "nie" },
          { topic: "Ocieplenie", answer: null },
        ],
      },
    ),
    words: ["wodoodporne", "ocieplane"],
  },
  // Numbers.
  { text: "Obcas 7 cm.", words: ["7"] },
  { text: "Obcas 6,5 cm.", draft: draftOf({ Obcas: 6.5 }), words: [] },
  { text: "Obcas 6,5 cm.", requests: ["Obcas ma 6,5 cm"], words: [] },
  { text: "Obcas 6,5 cm.", currentText: "<p>Obcas 6.5 cm</p>", words: [] },
  // Colors.
  {
    text: "Pasują czarne spodnie.",
    words: ["czarne"],
  },
  // The specification is written by the code from the parameters.
  {
    text: "Ocieplenie: brak\nWodoodporność: nie",
    draft: draftOf({ Ocieplenie: "brak", Wodoodporność: false }),
    words: [],
  },
];

const version = (
  command: TextVersion["command"],
  heading: string,
  blocks: TextVersion["blocks"],
): TextVersion => ({ command, request: "", heading, blocks });

const paragraph = (text: string) =>
  ({ type: "PARAGRAPH", lead: "", text }) as const;
const advantage = (lead: string, text: string) =>
  ({ type: "ADVANTAGE", lead, text }) as const;

const SALES = version("sales", "Wygoda na co dzień", [
  paragraph("Lekkie botki do pracy i na spacer."),
  paragraph("Wybierz wygodę!"),
]);
const ADVANTAGES = version("advantages", "Najważniejsze zalety", [
  advantage("Lekkie", "nie ciążą na stopach."),
  advantage("Zamek", "zakładasz je szybko."),
  advantage("", "pasują do spodni."),
]);

const shopReads = (html: string) =>
  parseProductDescription([
    { elementsTypes: ["text"], elements: [{ content: html }] },
  ]);

describe("AI descriptions", () => {
  it("lets the automat write only what nobody has written or asked for (K20, K21)", () => {
    let n = 0;
    // Title, specification with the starting rows, advantages, sales, size guide.
    const description = initialDescription(() => `s${++n}`);
    const [, spec, advantages, sales] = description;
    const write = (section: DraftSection): DraftSection => ({
      ...section,
      row: {
        ...section.row,
        elements: [{ image: "" }, { content: "<p>Wpisany tekst.</p>" }],
      },
    });
    const own: DraftSection = { ...sales, id: "own", promptId: undefined };
    const planned = (
      phase: Parameters<typeof autoSections>[1],
      sections = description,
      asked: string[] = [],
    ) =>
      autoSections(
        { id: "d", description: sections },
        phase,
        new Set(asked.map((id) => descriptionSubjectKey("d", id))),
      ).map(({ command }) => command);

    expect([
      planned("start"),
      planned("texts"),
      planned("texts", [spec, write(advantages), sales, own]),
      planned("start", [write(spec)]),
      planned("start", description, [spec.id]),
      planned("texts", description, [advantages.id]),
    ]).toEqual([
      ["specification"],
      ["advantages", "sales"],
      ["sales"],
      [],
      [],
      ["sales"],
    ]);

    const ready: Parameters<typeof canRunAuto>[0] = {
      doneStages: ["parameters"],
    };
    expect(
      [
        ready,
        { ...ready, doneStages: [] },
        { ...ready, addsColorTo: "product" },
        { ...ready, waitsForDraft: "draft" },
        { ...ready, publication: {} as ProductDraft["publication"] },
      ].map(canRunAuto),
    ).toEqual([true, false, false, false, false]);

    const question = (topic: string) => ({
      topic,
      text: `${topic}?`,
      kind: "OPEN" as const,
      options: [],
    });
    expect(
      unansweredQuestions(
        [question("Ocieplenie"), question("Rodzaj zamszu")],
        [{ topic: "ocieplenie ", answer: null }],
      ).map(({ topic }) => topic),
    ).toEqual(["Rodzaj zamszu"]);
  });

  it("warns about what the data of the shoe does not say (K5)", () => {
    for (const {
      text,
      draft = draftOf(),
      requests = [],
      currentText = null,
      words,
    } of WARNINGS) {
      const html = text
        .split("\n")
        .map((line) => `<p>${line}</p>`)
        .join("");
      const found = descriptionWarnings(html, {
        draft,
        requests,
        currentText,
      });
      expect(
        found.map(({ word }) => word),
        text,
      ).toEqual(words);
    }
  });

  it("builds texts the shop finds in their places (K2)", () => {
    const sales = sectionHtml(SALES, draftOf());
    const advantages = sectionHtml(ADVANTAGES, draftOf());

    expect(shopReads(sales).salesDescription).toBe(sales);
    expect(shopReads(advantages)).toEqual({
      advantages: [
        "✅ <strong>Lekkie</strong> nie ciążą na stopach.",
        "✅ <strong>Zamek</strong> zakładasz je szybko.",
        "✅ pasują do spodni.",
      ],
    });
  });

  it("keeps the answer of the model plain text in h2, p and bold only (K4)", () => {
    const answer = textOutput("own", {
      request: "Pianka",
      currentText: null,
    }).parse({
      heading: "✅ Pianka <EVA>",
      blocks: [
        {
          type: "ADVANTAGE",
          lead: "Lekka & cicha",
          text: "waży <200 g> ✅ &lt;",
        },
      ],
    }) as TextVersion;
    const html = sectionHtml(answer, draftOf());

    expect(html).toBe(
      "<h2>Pianka &lt;EVA&gt;</h2><p>✅ <strong>Lekka &amp; cicha</strong> waży &lt;200 g&gt; &amp;lt;</p>",
    );
    expect(plainTextOf(html)).toBe(
      "Pianka <EVA>\n✅ Lekka & cicha waży <200 g> &lt;",
    );
  });

  it("marks the bold name of an advantage for a correction and drops the marks from the answer", () => {
    const html = sectionHtml(ADVANTAGES, draftOf());
    expect(rewriteTextOf(html)).toContain(
      "✅ **Lekkie** nie ciążą na stopach.",
    );
    const answer = textOutput("rewrite", {
      request: "krócej",
      currentText: rewriteTextOf(html),
    }).parse({
      heading: "",
      blocks: [{ type: "ADVANTAGE", lead: "**Lekkie**", text: "nie ciążą." }],
    }) as TextVersion;
    expect(sectionHtml(answer, draftOf())).toContain(
      "<strong>Lekkie</strong> nie ciążą.",
    );
  });

  it("makes the call to action closing a sales text bold, also after a correction", () => {
    const sales = sectionHtml(SALES, draftOf());
    expect(sales).toBe(
      "<h2>Wygoda na co dzień</h2><p>Lekkie botki do pracy i na spacer.</p><p><strong>Wybierz wygodę!</strong></p>",
    );
    expect(
      sectionHtml(
        version("sales", "Wygoda", [paragraph("Lekkie botki.")]),
        draftOf(),
      ),
    ).toBe("<h2>Wygoda</h2><p>Lekkie botki.</p>");

    const corrected = (currentText: string) =>
      sectionHtml(
        textOutput("rewrite", { request: "krócej", currentText }).parse({
          heading: "Wygoda",
          blocks: [
            { type: "PARAGRAPH", lead: "", text: "Lekkie botki." },
            { type: "PARAGRAPH", lead: "", text: "Wybierz je!" },
          ],
        }) as TextVersion,
        draftOf(),
      );
    expect(corrected(rewriteTextOf(sales))).toContain(
      "<p><strong>Wybierz je!</strong></p>",
    );
    // Without a bold closing line, e.g. an own section or a bold name of an advantage only.
    expect(corrected("Wygoda\nLekkie botki.\nWybierz je!")).toContain(
      "<p>Wybierz je!</p>",
    );
    expect(
      corrected(rewriteTextOf(sectionHtml(ADVANTAGES, draftOf()))),
    ).toContain("<p>Wybierz je!</p>");
  });

  it("refuses an answer nobody can use (K2, K4)", () => {
    const ok = [SALES, ADVANTAGES];
    const refused: TextVersion[] = [
      version("own", "Sam nagłówek", []),
      version("own", "", [paragraph("Kolor {kolor}.")]),
      version("own", "", [paragraph("Zobacz na www.example.com")]),
      version("own", "", [paragraph("Napisz: sklep@example.pl")]),
      version("own", "", [paragraph("a".repeat(3001))]),
      // The shop takes "dane" inside a word for the heading of the data.
      { ...SALES, heading: "Dodane ciepło" },
      { ...SALES, heading: "" },
      { ...SALES, blocks: [] },
      { ...ADVANTAGES, blocks: ADVANTAGES.blocks.slice(1) },
      { ...ADVANTAGES, blocks: [...ADVANTAGES.blocks, paragraph("I tyle.")] },
    ];
    for (const answer of ok) expect(refuseText(answer)).toBeNull();
    for (const answer of refused)
      expect(refuseText(answer), JSON.stringify(answer)).not.toBeNull();
  });

  it("writes a specification with the values the draft has now (K3)", () => {
    const saved: DescriptionVersion = {
      command: "specification",
      rows: [
        { name: "Zapięcie", unit: null },
        { name: "Wysokość obcasa", unit: "cm" },
        { name: "Materiał", unit: null },
        { name: "Ocieplenie", unit: null },
      ],
    };
    const now = draftOf({
      Zapięcie: ["rzep", "zamek"],
      "Wysokość obcasa": 6.5,
      Materiał: "",
    });

    expect(sectionHtml(saved, now)).toBe(
      `${SPECIFICATION_START}<p>Zapięcie: <strong>rzep, zamek</strong></p><p>Wysokość obcasa: <strong>6,5 cm</strong></p>`,
    );
  });

  it('keeps the code of the producer and "bez marki" out of the facts (K17)', () => {
    const draft = draftOf({
      "Kod producenta": "TR-90",
      Model: "tr-90",
      Seria: "Trail",
      Marka: "bez marki",
    });

    expect(parameterFacts(draft, null)).toEqual([
      { name: "Seria", value: "Trail", unit: null },
    ]);
  });
});
