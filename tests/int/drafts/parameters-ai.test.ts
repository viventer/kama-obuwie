import { beforeEach, describe, expect, it } from "vitest";
import {
  NO_PHOTOS,
  NOTHING_TO_FILL,
  parametersSubjectKey,
} from "@/modules/drafts/parametersProposal";
import {
  acceptParametersProposal,
  generateParameters,
} from "@/modules/drafts/server/parametersAi";
import { draftPhotos, drafts, readDraft } from "@/modules/drafts/server/store";
import type { Actor } from "@/server/auth/permissions";
import { adminDB, adminStorage } from "@/server/firebase";
import {
  deliver,
  jobOf,
  panelUser,
  startQstash,
  stored,
  viewOf,
} from "../../drivers/ai";
import { seedAllegroTokenOnlyInFirestore } from "../../drivers/auth";
import { savedDraft } from "../../drivers/drafts";
import { fake } from "../../drivers/fakeServices";
import { buildCategory } from "../../fixtures/category";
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

const CATEGORY = "category-sneakers";

const parameter = (
  id: string,
  name: string,
  values: string[],
  required = true,
) => ({
  id,
  name,
  type: "dictionary",
  required,
  unit: null,
  restrictions: { multipleChoices: false },
  dictionary: values.map((value) => ({
    id: `${id}_${value}`,
    value,
    dependsOnValueIds: [],
  })),
});

const PARAMETERS = [
  parameter("1", "Marka", ["Lavora"]),
  parameter("2", "Zapięcie", ["sznurowane", "rzep"]),
  parameter("3", "Materiał zewnętrzny", ["skóra", "tkanina"]),
];

const ANSWER = {
  parameters: {
    p_2: { status: "VALUE", values: ["sznurowane"], question: "" },
    p_3: { status: "ASK", values: ["skóra"], question: "Co jest na metce?" },
  },
  features: ["na co dzień"],
};

let anna: Actor;
let kasia: Actor;
beforeEach(async () => {
  startQstash();
  fake.productParameters = PARAMETERS;
  await seedAllegroTokenOnlyInFirestore();
  await adminDB.collection("categories").doc(CATEGORY).set(buildCategory());
  anna = await panelUser("Anna");
  kasia = await panelUser("Kasia");
});

const emptyDraft = (
  id: string,
  change: Parameters<typeof savedDraft>[1] = {},
) =>
  savedDraft(id, {
    categoryId: CATEGORY,
    parameters: { required: {}, optional: {} },
    features: [],
    ...change,
  });

/** The content of a thumbnail says which photo it is, so the request shows what was sent. */
async function saveThumbnails(photoIds: string[]) {
  await Promise.all(
    photoIds.map((id) =>
      adminStorage.bucket().file(`drafts/${id}/thumb.jpg`).save(`thumb:${id}`),
    ),
  );
}

async function generated(draftId: string): Promise<void> {
  const draft = await readDraft(draftId);
  await saveThumbnails(draft?.colors.flatMap(({ photoIds }) => photoIds) ?? []);
  fake.aiOutput = ANSWER;
  expect(
    await deliver(
      jobOf(await generateParameters(anna, { draftId, categoryId: CATEGORY })),
    ),
  ).toBe(200);
}

const sentPhotos = (): string[] =>
  [...JSON.stringify(fake.aiRequests[0].body).matchAll(/"([A-Za-z0-9+/=]+)"/g)]
    .map(([, data]) => Buffer.from(data, "base64").toString())
    .filter((text) => text.startsWith("thumb:"))
    .map((text) => text.slice("thumb:".length));

describe("parameters with AI", () => {
  it("makes a version of proposals from chosen photos and leaves the draft as it is (K9, K16)", async () => {
    const draft = await emptyDraft("draft-ai");
    const [first, second, third] = draft.colors;
    await draftPhotos()
      .doc(first.photoIds[0])
      .update({ ai: { kind: "use", format: "square" } });
    const before = await readDraft("draft-ai");

    await generated("draft-ai");

    expect(fake.aiRequests).toHaveLength(1);
    expect(fake.aiRequests[0].model).toBe("openai/gpt-6-luna");
    expect(sentPhotos()).toEqual([
      ...first.photoIds.slice(1, 5),
      ...second.photoIds.slice(0, 2),
      ...third.photoIds.slice(0, 2),
    ]);
    expect(
      await viewOf(anna, parametersSubjectKey("draft-ai", CATEGORY)),
    ).toMatchObject({
      state: "PROPOSAL",
      versions: [{ n: 1, output: ANSWER }],
    });
    expect(await readDraft("draft-ai")).toEqual(before);
  });

  it("refuses a person who does not edit the model, in both actions (K14)", async () => {
    await emptyDraft("draft-locked");
    await generated("draft-locked");

    for (const call of [
      () =>
        generateParameters(kasia, {
          draftId: "draft-locked",
          categoryId: CATEGORY,
        }),
      () =>
        acceptParametersProposal(kasia, {
          draftId: "draft-locked",
          categoryId: CATEGORY,
          n: 1,
        }),
    ])
      await expect(call()).rejects.toMatchObject({ code: "CONFLICT" });
    expect(fake.aiRequests).toHaveLength(1);
  });

  it("refuses without photos and without an empty field, and calls no model (K15)", async () => {
    const { colors } = await emptyDraft("draft-full", {
      parameters: {
        required: {
          Zapięcie: "rzep",
          "Materiał zewnętrzny": "skóra",
        },
        optional: {},
      },
      features: ["lekkie"],
    });
    await expect(
      generateParameters(anna, { draftId: "draft-full", categoryId: CATEGORY }),
    ).rejects.toMatchObject({ code: "INVALID", message: NOTHING_TO_FILL });

    await emptyDraft("draft-bare", {
      colors: colors.map((color) => ({ ...color, photoIds: [] })),
    });
    await expect(
      generateParameters(anna, { draftId: "draft-bare", categoryId: CATEGORY }),
    ).rejects.toMatchObject({ code: "INVALID", message: NO_PHOTOS });
    expect(fake.aiRequests).toEqual([]);
  });

  it("refuses a model that takes its parameters from another one, and a category changed meanwhile", async () => {
    await emptyDraft("draft-color", { addsColorTo: "product-1" });
    await emptyDraft("draft-moved", { categoryId: "category-boots" });
    for (const draftId of ["draft-color", "draft-moved"])
      await expect(
        generateParameters(anna, { draftId, categoryId: CATEGORY }),
      ).rejects.toMatchObject({ code: "INVALID" });
    expect(fake.aiRequests).toEqual([]);
  });

  it("marks a version as accepted once nothing in it waits, with what the person changed (K11)", async () => {
    await emptyDraft("draft-accept");
    await generated("draft-accept");
    const key = parametersSubjectKey("draft-accept", CATEGORY);
    const accept = (n: number) =>
      acceptParametersProposal(anna, {
        draftId: "draft-accept",
        categoryId: CATEGORY,
        n,
      });
    const fill = (required: Record<string, string>, features: string[]) =>
      drafts()
        .doc("draft-accept")
        .update({ parameters: { required, optional: {} }, features });

    // The brand, the material and the feature still wait.
    await fill({ Zapięcie: "sznurowane" }, []);
    await accept(1);
    expect((await stored(key)).accepted).toBeNull();

    await fill(
      {
        Marka: "Lavora",
        Zapięcie: "sznurowane",
        "Materiał zewnętrzny": "tkanina",
      },
      ["na co dzień"],
    );
    await accept(1);
    await accept(1);
    expect((await stored(key)).accepted).toMatchObject({
      n: 1,
      edited: false,
    });

    await fill({ Marka: "Lavora", "Materiał zewnętrzny": "tkanina" }, []);
    await generated("draft-accept");
    await fill(
      {
        Marka: "Lavora",
        Zapięcie: "rzep",
        "Materiał zewnętrzny": "tkanina",
      },
      ["na co dzień"],
    );
    await accept(2);
    expect((await stored(key)).accepted).toMatchObject({ n: 2, edited: true });
  });
});
