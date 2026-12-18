import { beforeEach, describe, expect, it } from "vitest";
import {
  acceptTitle,
  findSimilarTitles,
  generateTitles,
} from "@/modules/drafts/server/service";
import { drafts } from "@/modules/drafts/server/store";
import { titleSubjectKey } from "@/modules/drafts/titlesProposal";
import type { Actor } from "@/server/auth/permissions";
import { AppError } from "@/server/errors";
import { adminDB, adminStorage } from "@/server/firebase";
import {
  deliver,
  jobOf,
  panelUser,
  startQstash,
  viewOf,
} from "../../drivers/ai";
import { savedDraft } from "../../drivers/drafts";
import { fake } from "../../drivers/fakeServices";
import { buildOffer } from "../../fixtures/offer";
import { buildProduct } from "../../fixtures/product";
import { isolateTests } from "../../support/intTests";

const CODE = "TR-9014";
const GOOD = [1, 2, 3, 4].map(
  (n) =>
    `BOTKI DAMSKIE Na Obcasie Klocku Eleganckie Wygodne Modne ${"ABCD"[n - 1]}las`,
);
const TARGET = { draftId: "draft-titles", colorId: "c-black" };
const KEY = titleSubjectKey(TARGET.draftId, TARGET.colorId);

let anna: Actor;
let kasia: Actor;

isolateTests();
beforeEach(async () => {
  startQstash();
  anna = await panelUser("Anna");
  kasia = await panelUser("Kasia");
  await adminDB.collection("categories").doc("category-boots").set({
    name: "botki",
    rootCategory: "obuwie damskie",
    allegroCategoryId: "1",
  });
});

/** The draft of the mockup: three colors, `c-white` first. The one to fill has no title yet. */
async function draftWithColors(change: Parameters<typeof savedDraft>[1] = {}) {
  const draft = await savedDraft(TARGET.draftId, {
    manufacturerCode: CODE,
    categoryId: "category-boots",
    parameters: {
      required: { "Kod producenta": CODE, "Materiał zewnętrzny": "filc" },
      optional: {},
    },
    ...change,
  });
  const colors = draft.colors.map((color) => ({
    ...color,
    title: color.id === TARGET.colorId ? "" : color.title,
  }));
  await drafts().doc(TARGET.draftId).update({ colors });
  // The worker reads the previews from Storage.
  for (const id of colors.flatMap(({ photoIds }) => photoIds))
    await adminStorage.bucket().file(`drafts/${id}/thumb.jpg`).save("jpg");
  return colors;
}

const storedDraft = async () =>
  (await drafts().doc(TARGET.draftId).get()).data();

const refusalOf = (call: Promise<unknown>) =>
  call.then(
    () => null,
    (error: unknown) =>
      error instanceof AppError ? [error.code, error.message] : error,
  );

async function generate(
  titles: string[],
  fix?: { instruction: string; basedOn: number },
): Promise<void> {
  fake.aiOutput = { titles };
  const result = await generateTitles(anna, { ...TARGET, fix });
  expect(await deliver(jobOf(result))).toBe(200);
}

describe("AI titles", () => {
  it("saves only the good titles of a proposal, leaves the draft alone and sends the model the title of another color without the code (K5, K7, K8, K16)", async () => {
    const [white] = await draftWithColors();
    const before = await storedDraft();

    await generate(["Tanie botki damskie", ...GOOD]);

    expect((await viewOf(anna, KEY)).versions).toMatchObject([
      { n: 1, output: { titles: GOOD.slice(0, 3) } },
    ]);
    expect(await storedDraft()).toEqual(before);
    const sent = JSON.stringify(fake.aiRequests[0].body);
    expect(sent).toContain(white.title);
    expect(sent).toContain("Kategoria: botki damskie");
    expect(sent).toContain("Materiał zewnętrzny: filc");
    expect(sent).not.toContain(CODE);
  });

  it("follows the title of the offer when the color joins a published model (K5)", async () => {
    await draftWithColors({ addsColorTo: "product-1" });
    const title = "BOTKI DAMSKIE Z Oferty Na Obcasie Klocku Eleganckie Wygodne";
    await adminDB
      .collection("products")
      .doc("product-1")
      .set(
        buildProduct({
          colorVariants: [{ color: "biały" }, { color: "szary" }],
          // The offer of the first color is gone.
          offersIds: { biały: "offer-gone", szary: "offer-1" },
        }),
      );
    await adminDB
      .collection("offers")
      .doc("offer-1")
      .set(buildOffer({ title }));

    await generate(GOOD);
    expect(JSON.stringify(fake.aiRequests[0].body)).toContain(title);
  });

  it("refuses without the lock and without a category, before anything is asked (K13, K14)", async () => {
    await draftWithColors();
    // Anna takes the lock with this call.
    await generate(GOOD);
    for (const call of [
      () => generateTitles(kasia, TARGET),
      () => acceptTitle(kasia, { ...TARGET, n: 1 }),
    ])
      expect(await refusalOf(call())).toMatchObject(["CONFLICT", {}]);
    expect((await viewOf(anna, KEY)).accepted).toBeNull();

    await draftWithColors({ categoryId: undefined });
    expect(await refusalOf(generateTitles(anna, TARGET))).toEqual([
      "INVALID",
      "Wybierz najpierw kategorię w etapie Parametry.",
    ]);
    expect(fake.aiRequests).toHaveLength(1);
    expect(fake.qstashMessages).toHaveLength(1);
  });

  it("marks the accepted version edited only when the saved title is none of it (K10)", async () => {
    const colors = await draftWithColors();
    await generate(GOOD);
    const editedAfter = async (title: string) => {
      await drafts()
        .doc(TARGET.draftId)
        .update({
          colors: colors.map((color) =>
            color.id === TARGET.colorId ? { ...color, title } : color,
          ),
        });
      await acceptTitle(anna, { ...TARGET, n: 1 });
      return (await viewOf(anna, KEY)).accepted?.edited;
    };

    expect(await editedAfter(GOOD[1])).toBe(false);
    expect(await editedAfter(`${GOOD[1]} Czarne`)).toBe(true);
  });

  it("keeps what a person asked for in the next correction", async () => {
    await draftWithColors();
    const asked = "BOTKI DAMSKIE Torven Wodoodporne Na Obcasie";
    await generate(GOOD);
    await generate([asked], {
      instruction: "Dodaj markę i słowo wodoodporne",
      basedOn: 1,
    });
    await generate([asked], { instruction: "Krócej", basedOn: 2 });
    expect((await viewOf(anna, KEY)).versions.at(-1)).toMatchObject({
      n: 3,
      output: { titles: [asked] },
    });
  });

  it("shows an error when no title of the answer is good (K6)", async () => {
    await draftWithColors();
    await generate(["Tanie botki damskie"]);
    expect(await viewOf(anna, KEY)).toMatchObject({
      state: "ERROR",
      versions: [],
    });
  });
});

describe("Similar titles", () => {
  /** An offered model of the category with the title of its only offer. */
  async function model(
    id: string,
    title: string,
    values: Record<string, string>,
    categoryId = "category-boots",
  ) {
    await adminDB
      .collection("offers")
      .doc(`offer-${id}`)
      .set(buildOffer({ title }));
    await adminDB
      .collection("products")
      .doc(id)
      .set(
        buildProduct({
          categoryId,
          parameters: { required: values, optional: {} },
          offersIds: { czarny: `offer-${id}` },
        }),
      );
  }

  it("offers the title of the joined model and the most similar models of the gender, and gives the AI the same ones", async () => {
    await draftWithColors({
      addsColorTo: "joined",
      parameters: {
        required: { "Materiał zewnętrzny": "filc", Płeć: "kobieta" },
        optional: {},
      },
    });
    await model("joined", "BOTKI DAMSKIE Tego Modelu", {
      "Materiał zewnętrzny": "filc",
      Płeć: "kobieta",
    });
    await model("same", "BOTKI DAMSKIE Filcowe Ciepłe", {
      "Materiał zewnętrzny": "filc",
      Płeć: "kobieta",
    });
    await model("other", "BOTKI DAMSKIE Skórzane Eleganckie", {
      "Materiał zewnętrzny": "skóra naturalna",
      Płeć: "kobieta",
    });
    await model("man", "BOTKI MĘSKIE Filcowe Ciepłe", {
      "Materiał zewnętrzny": "filc",
      Płeć: "mężczyzna",
    });
    await model(
      "elsewhere",
      "SANDAŁY DAMSKIE Filcowe",
      { "Materiał zewnętrzny": "filc", Płeć: "kobieta" },
      "category-sandals",
    );

    expect(
      await findSimilarTitles(anna, { draftId: TARGET.draftId }),
    ).toMatchObject({
      categoryChosen: true,
      modelTitle: { title: "BOTKI DAMSKIE Tego Modelu" },
      similar: [
        { title: "BOTKI DAMSKIE Filcowe Ciepłe" },
        { title: "BOTKI DAMSKIE Skórzane Eleganckie" },
      ],
    });

    await generate(GOOD);
    const body = fake.aiRequests[0].body;
    expect(JSON.stringify(body)).toContain("BOTKI DAMSKIE Filcowe Ciepłe");
    expect(JSON.stringify(body)).not.toContain("BOTKI MĘSKIE");
    expect(body).toMatchObject({ reasoning: "low" });
  });

  it("asks for the category first", async () => {
    await draftWithColors({ categoryId: undefined });
    expect(await findSimilarTitles(anna, { draftId: TARGET.draftId })).toEqual({
      categoryChosen: false,
    });
  });
});
