import { beforeEach, describe, expect, it } from "vitest";
import {
  type DescriptionAutoInput,
  type DescriptionCommand,
  DescriptionVersionSchema,
  descriptionQuestionsSubjectKey,
  descriptionSubjectKey,
  sectionHtml,
} from "@/modules/drafts/descriptionProposal";
import type { DraftSection } from "@/modules/drafts/schemas";
import {
  acceptDescriptions,
  generateDescription,
  runDescriptionAuto,
  unlockDraft,
} from "@/modules/drafts/server/service";
import { drafts, readDraft } from "@/modules/drafts/server/store";
import type { Actor } from "@/server/auth/permissions";
import { AppError } from "@/server/errors";
import { adminDB, adminStorage } from "@/server/firebase";
import {
  deliver,
  jobOf,
  panelUser,
  pastUsage,
  startQstash,
  viewOf,
} from "../../drivers/ai";
import { seedAllegroTokenOnlyInFirestore } from "../../drivers/auth";
import { savedDraft, savedPhoto } from "../../drivers/drafts";
import { fake } from "../../drivers/fakeServices";
import { buildCategory } from "../../fixtures/category";
import { buildOffer } from "../../fixtures/offer";
import { buildProduct } from "../../fixtures/product";
import { isolateTests } from "../../support/intTests";

isolateTests();

// Read once, when the app asks for Allegro for the first time. The answers come from the fake.
Object.assign(process.env, {
  ALLEGRO_CLIENT_ID: "fixture",
  ALLEGRO_CLIENT_SECRET: "fixture",
  ALLEGRO_USER_AGENT: "fixture",
  AL1_CLIENT_ID: "fixture",
  AL1_CLIENT_SECRET: "fixture",
  AL1_LOGIN: "fixture-store",
  RESPONSIBLE_PERSON_NAME: "fixture",
});

const DRAFT = "draft-description";
const CATEGORY = "category-sneakers";
const CODE = "TR-9014";
const HEEL = "Wysokość obcasa/platformy";

const section = (
  id: string,
  content: string,
  promptId?: DraftSection["promptId"],
): DraftSection => ({
  id,
  kind: "text",
  ...(promptId ? { promptId } : {}),
  row: {
    elementsTypes: ["image", "text"],
    elements: [{ image: "1" }, { content }],
  },
});

const SECTIONS: DraftSection[] = [
  section("s-sales", "", "sales"),
  section("s-spec", "", "specification"),
  section("s-advantages", "", "advantages"),
  section("s-own", "<p>Miękka wkładka, rozmiar {rozmiar}.</p>"),
  {
    id: "s-photos",
    kind: "text",
    row: { elementsTypes: ["image"], elements: [{ image: "1" }] },
  },
];

const SALES = {
  heading: "Wygoda na co dzień",
  blocks: [{ type: "PARAGRAPH", lead: "", text: "Lekkie buty do pracy." }],
};
const ADVANTAGES = {
  heading: "",
  blocks: ["Lekkie", "Miękkie", "Wsuwane"].map((lead) => ({
    type: "ADVANTAGE",
    lead,
    text: "wygodne na co dzień.",
  })),
};

let anna: Actor;
let kasia: Actor;
beforeEach(async () => {
  startQstash();
  fake.productParameters = [
    {
      id: "1",
      name: HEEL,
      type: "float",
      required: true,
      unit: "cm",
      restrictions: {},
    },
  ];
  await seedAllegroTokenOnlyInFirestore();
  await adminDB.collection("categories").doc(CATEGORY).set(buildCategory());
  anna = await panelUser("Anna");
  kasia = await panelUser("Kasia");
});

/** The filled in model of the mockup with three colors and these sections. */
async function describedDraft(change: Parameters<typeof savedDraft>[1] = {}) {
  const draft = await savedDraft(DRAFT, {
    manufacturerCode: CODE,
    categoryId: CATEGORY,
    parameters: {
      required: { "Kod producenta": CODE, [HEEL]: 6.5 },
      optional: {},
    },
    features: ["na co dzień"],
    description: SECTIONS,
    ...change,
  });
  // The worker reads the previews from Storage. Each one says which photo it is.
  for (const id of draft.colors.flatMap(({ photoIds }) => photoIds))
    await adminStorage
      .bucket()
      .file(`drafts/${id}/thumb.jpg`)
      .save(`thumb of ${id}`);
  return draft;
}

const ask = (
  sectionId: string,
  command: DescriptionCommand,
  extra: {
    request?: string;
    fix?: { instruction: string; basedOn: number };
  } = {},
  actor = anna,
) =>
  generateDescription(actor, {
    draftId: DRAFT,
    sectionId,
    command,
    request: "",
    ...extra,
  });

async function generate(
  output: unknown,
  ...args: Parameters<typeof ask>
): Promise<string> {
  fake.aiOutput = output;
  expect(await deliver(jobOf(await ask(...args)))).toBe(200);
  return JSON.stringify(fake.aiRequests.at(-1)?.body);
}

const versionsOf = async (sectionId: string) =>
  (await viewOf(anna, descriptionSubjectKey(DRAFT, sectionId))).versions;

const auto = (phase: DescriptionAutoInput["phase"], actor = anna) =>
  runDescriptionAuto(actor, { draftId: DRAFT, phase });

const keyOf = (sectionId: string) => descriptionSubjectKey(DRAFT, sectionId);
const QUESTIONS_KEY = descriptionQuestionsSubjectKey(DRAFT);

/** Delivers the message number `index` with this answer of the model. Returns what the model got. */
async function deliverMessage(index: number, output: unknown): Promise<string> {
  fake.aiOutput = output;
  const { jobId } = fake.qstashMessages[index] as { jobId: string };
  expect(await deliver(jobId)).toBe(200);
  return JSON.stringify(fake.aiRequests.at(-1)?.body);
}

const storedDraft = async () => (await drafts().doc(DRAFT).get()).data();

const refusalOf = (call: Promise<unknown>) =>
  call.then(
    () => null,
    (error: unknown) =>
      error instanceof AppError ? [error.code, error.message] : error,
  );

describe("AI descriptions", () => {
  it("saves a version from the signed message, leaves the draft alone and sends two real photos without the code, prices and colors (K7, K17)", async () => {
    const [color] = (await describedDraft()).colors;
    const [ai, first, second, third] = color.photoIds;
    await savedPhoto(ai, {
      draftId: DRAFT,
      ai: { kind: "thumb", format: "square" },
    });
    await adminDB
      .collection("products")
      .doc("product-similar")
      .set(
        buildProduct({
          categoryId: CATEGORY,
          offersIds: { biały: "offer-similar" },
          description: [
            {
              elementsTypes: ["text"],
              elements: [
                { content: "<p>Opis podobnych butów</p><p>{rozmiarówka}</p>" },
              ],
            },
          ],
        }),
      );
    await adminDB
      .collection("offers")
      .doc("offer-similar")
      .set(buildOffer({ title: "Podobne buty" }));
    const before = await storedDraft();

    const sent = await generate(SALES, "s-sales", "sales");

    expect(await versionsOf("s-sales")).toMatchObject([
      { n: 1, output: { command: "sales", heading: SALES.heading } },
    ]);
    expect(await storedDraft()).toEqual(before);
    const base64 = (id: string) =>
      Buffer.from(`thumb of ${id}`).toString("base64");
    expect(
      [ai, first, second, third].map((id) => sent.includes(base64(id))),
    ).toEqual([false, true, true, false]);
    expect(sent).toContain(`${HEEL}: 6,5 cm`);
    expect(sent).toContain("Opis podobnych butów");
    expect(sent).toContain("Miękka wkładka, rozmiar .");
    expect(sent).not.toMatch(/\{rozmiar|TR-9014|biał|srebrn|beżow|kremow/);
    const { purchasePrice, suggestedPrice } = (await readDraft(DRAFT))!.basics;
    for (const price of [purchasePrice, suggestedPrice])
      expect(sent).not.toContain(`: ${price}`);

    await generate({ names: [HEEL] }, "s-spec", "specification");
    expect((await versionsOf("s-spec"))[0].output).toEqual({
      command: "specification",
      rows: [{ name: HEEL, unit: "cm" }],
    });
  });

  it("corrects a version with its own command and request, not with those of the card (K13)", async () => {
    await describedDraft();
    const own = { heading: "Lekka podeszwa", blocks: SALES.blocks };
    await generate(own, "s-own", "own", {
      request: "Podeszwa z pianki EVA",
    });

    const sent = await generate(own, "s-own", "sales", {
      request: "Z listy",
      fix: { instruction: "Krócej", basedOn: 1 },
    });

    expect(sent).toContain("tekst dodatkowej sekcji");
    expect(sent).toContain("Polecenie użytkownika: Podeszwa z pianki EVA");
    expect(sent).not.toContain("Z listy");
    expect((await versionsOf("s-own"))[1].output).toMatchObject({
      command: "own",
      request: "Podeszwa z pianki EVA",
    });
    // Nor is a request left next to a ready instruction.
    expect(
      await generate(SALES, "s-sales", "sales", { request: "Z listy" }),
    ).not.toContain("Z listy");
  });

  it("refuses before the model is asked (K14, K15, K18)", async () => {
    const invalid = async (call: Promise<unknown>, message: string) =>
      expect(await refusalOf(call)).toEqual(["INVALID", message]);

    await describedDraft({ categoryId: undefined });
    await invalid(
      ask("s-sales", "sales"),
      "Wybierz najpierw kategorię w etapie Parametry.",
    );
    await describedDraft({
      parameters: { required: { "Kod producenta": CODE }, optional: {} },
    });
    await invalid(
      ask("s-spec", "specification"),
      "Wypełnij najpierw parametry, z których ma powstać specyfikacja.",
    );
    await describedDraft({ addsColorTo: "product-1" });
    await invalid(
      ask("s-sales", "sales"),
      "Opis jest przejęty z modelu i nie można go tu zmienić.",
    );
    await describedDraft();
    await invalid(ask("s-gone", "sales"), "Tej sekcji nie ma już w opisie.");
    await invalid(
      ask("s-photos", "sales"),
      "Ta sekcja nie ma miejsca na tekst.",
    );
    await invalid(
      ask("s-sales", "rewrite", { request: "Krócej" }),
      "Poprawić można tylko wpisany tekst bez zmiennych w klamrach.",
    );
    // Anna holds the lock since the first call.
    for (const call of [
      () => ask("s-sales", "sales", {}, kasia),
      () =>
        acceptDescriptions(kasia, {
          draftId: DRAFT,
          sections: [{ sectionId: "s-sales", n: 1 }],
        }),
    ])
      expect(await refusalOf(call())).toMatchObject(["CONFLICT", {}]);

    // Allegro gives no list of parameters.
    fake.productParameters = null as unknown as typeof fake.productParameters;
    expect(await refusalOf(ask("s-spec", "specification"))).toEqual([
      "EXTERNAL",
      "Nie udało się pobrać parametrów z Allegro. Spróbuj ponownie.",
    ]);
    expect(fake.aiRequests).toHaveLength(0);
    expect(fake.qstashMessages).toHaveLength(0);

    // The other texts are still written, without units.
    const sent = await generate(SALES, "s-sales", "sales");
    expect(sent).toContain(`${HEEL}: 6,5`);
    expect(sent).not.toContain(`${HEEL}: 6,5 cm`);
  });

  it("marks each accepted version edited only when its text was changed, and writes no text (K9)", async () => {
    const draft = await describedDraft();
    await generate(SALES, "s-sales", "sales");
    await generate(ADVANTAGES, "s-advantages", "advantages");
    const textOf = async (sectionId: string) =>
      sectionHtml(
        DescriptionVersionSchema.parse((await versionsOf(sectionId))[0].output),
        draft,
      );
    // The editor may write the same text with other tags and spaces.
    const sales = (await textOf("s-sales")).replace(
      "Lekkie buty",
      "Lekkie&nbsp;buty",
    );
    const advantages = (await textOf("s-advantages")).replace(
      "Miękkie",
      "Ciepłe",
    );
    await drafts()
      .doc(DRAFT)
      .update({
        description: [
          section("s-sales", sales, "sales"),
          section("s-advantages", advantages, "advantages"),
        ],
      });
    const before = await storedDraft();
    const accept = () =>
      acceptDescriptions(anna, {
        draftId: DRAFT,
        sections: ["s-sales", "s-advantages", "s-gone"].map((sectionId) => ({
          sectionId,
          n: 1,
        })),
      });

    await accept();
    await accept();

    for (const [sectionId, edited] of [
      ["s-sales", false],
      ["s-advantages", true],
    ] as const)
      expect(
        (await viewOf(anna, descriptionSubjectKey(DRAFT, sectionId))).accepted,
      ).toMatchObject({ n: 1, edited });
    expect(await storedDraft()).toEqual(before);
  });

  it("asks for the questions and the specification once, and the answers reach the texts (K19, K21, K22)", async () => {
    await describedDraft();

    expect(await auto("start")).toEqual({
      started: [QUESTIONS_KEY, keyOf("s-spec")],
      limit: null,
    });
    // A refresh or a second window, while both still generate.
    expect(await auto("start")).toEqual({ started: [], limit: null });

    // What the card cannot show or save is cut off.
    const question = (topic: string, kind: string, options: string[] = []) => ({
      topic,
      text: ` ${topic}? `,
      kind,
      options,
    });
    await deliverMessage(0, {
      questions: [
        question(" Ocieplenie ", "CHOICE", ["gęste", " ", "cienkie"]),
        question("ocieplenie", "OPEN"),
        question("Rodzaj zamszu", "CHOICE", ["naturalny"]),
        question("Wkładka ".repeat(20), "YES_NO", ["tak"]),
        question("Czwarte", "OPEN"),
      ],
    });
    expect(
      (await viewOf(anna, QUESTIONS_KEY)).versions[0].output,
    ).toMatchObject({
      questions: [
        {
          topic: "Ocieplenie",
          text: "Ocieplenie ?",
          kind: "CHOICE",
          options: ["gęste", "cienkie"],
        },
        { topic: "Rodzaj zamszu", kind: "OPEN", options: [] },
        {
          topic: "Wkładka ".repeat(20).slice(0, 60).trim(),
          kind: "YES_NO",
          options: [],
        },
      ],
    });
    await deliverMessage(1, { names: [HEEL] });
    expect(await auto("start")).toEqual({ started: [], limit: null });
    expect(fake.qstashMessages).toHaveLength(2);

    await drafts()
      .doc(DRAFT)
      .update({
        descriptionFacts: [
          { topic: "Ocieplenie", answer: "cienkie" },
          { topic: "Rodzaj zamszu", answer: null },
        ],
      });
    expect((await auto("texts")).started).toEqual([
      keyOf("s-sales"),
      keyOf("s-advantages"),
    ]);
    const sent = await deliverMessage(2, SALES);
    expect(sent).toContain("Ocieplenie: cienkie");
    expect(sent).toContain("Rodzaj zamszu: nie wiem (nie pisz o tym)");
  });

  it("writes by itself only free sections of a ready model, for the person who edits it (K20)", async () => {
    const nothing = { started: [], limit: null };
    await describedDraft({ addsColorTo: "product-1" });
    expect(await auto("start")).toEqual(nothing);
    await describedDraft({ doneStages: ["basics", "photos"] });
    expect(await auto("start")).toEqual(nothing);

    // Answers that no text would use, e.g. after an import, are not asked for.
    await describedDraft({
      description: [section("s-imported", "<p>Z importu.</p>", "sales")],
    });
    expect(await auto("start")).toEqual(nothing);

    await describedDraft({
      description: [
        section("s-sales", "", "sales"),
        section("s-written", "<p>Wpisany tekst.</p>", "advantages"),
        section("s-free", "", "advantages"),
      ],
    });
    expect(await refusalOf(auto("texts", kasia))).toMatchObject([
      "CONFLICT",
      {},
    ]);
    expect(fake.qstashMessages).toHaveLength(0);
    await generate(SALES, "s-sales", "sales");
    expect((await auto("texts")).started).toEqual([keyOf("s-free")]);

    // A limit starts nothing and leaves no mark, so another entry tries again.
    await describedDraft({
      parameters: { required: { "Kod producenta": CODE }, optional: {} },
      description: [
        section("s-new-spec", "", "specification"),
        section("s-new-sales", "", "sales"),
      ],
    });
    const tired = await panelUser("Ola");
    await pastUsage(tired, 5);
    await unlockDraft(anna, { id: DRAFT, windowId: "" });
    expect(await auto("start", tired)).toMatchObject({
      started: [],
      limit: { scope: "USER" },
    });
    // A specification without parameters is left out and does not stop the questions.
    await unlockDraft(tired, { id: DRAFT, windowId: "" });
    expect(await auto("start")).toEqual({
      started: [QUESTIONS_KEY],
      limit: null,
    });
  });
});
