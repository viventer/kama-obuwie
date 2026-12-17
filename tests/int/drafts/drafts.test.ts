import { randomUUID } from "node:crypto";
import { beforeEach, describe, expect, it } from "vitest";
import type { ProductDraft, StageData } from "@/modules/drafts/schemas";
import {
  changeIdentity,
  deleteDraft,
  postponeColor,
  saveDraftStage,
  setStageDone,
} from "@/modules/drafts/server/drafts";
import { lockDraft, unlockDraft } from "@/modules/drafts/server/lock";
import {
  addPhotoVersion,
  createAiPhoto,
  isPhotoInUse,
} from "@/modules/drafts/server/photos";
import { readDraft, readPhotos } from "@/modules/drafts/server/store";
import { stageDataOf } from "@/modules/drafts/transitions";
import { DEFAULT_ALLEGRO_RESPONSIBLE_PRODUCER_NAME } from "@/modules/offers/constants";
import type { Actor } from "@/server/auth/permissions";
import { adminDB } from "@/server/firebase";
import { panelUser } from "../../drivers/ai";
import {
  basisOf,
  completeDraft,
  hasFile,
  savedDraft,
  savedPhoto,
} from "../../drivers/drafts";
import { isolateTests } from "../../support/intTests";

isolateTests();

const draftId = "draft-1";
let anna: Actor;
let kasia: Actor;
beforeEach(async () => {
  anna = await panelUser("Anna");
  kasia = await panelUser("Kasia");
});

/** A save of Dane podstawowe with these fields changed. */
const basicsChange = (
  draft: ProductDraft,
  change: Partial<StageData<"basics">>,
) => ({
  stage: "basics" as const,
  data: { ...stageDataOf(draft, "basics"), ...change },
});

describe("saving a stage", () => {
  const titles = (
    draft: Parameters<typeof stageDataOf>[0],
    title: string,
  ): { stage: "titles"; data: StageData<"titles"> } => {
    const data = stageDataOf(draft, "titles");
    return {
      stage: "titles",
      data: { ...data, colors: data.colors.map((c) => ({ ...c, title })) },
    };
  };

  it("is written once, and neither an old window nor another person can overwrite it", async () => {
    const draft = await savedDraft(draftId);
    const save = {
      draftId,
      change: titles(draft, "Sneakersy damskie Lavora wygodne"),
      ...basisOf(),
    };
    const answer = await saveDraftStage(anna, save);
    expect(answer).toMatchObject({ revision: 2 });
    // The answer got lost and the same save came again.
    expect(await saveDraftStage(anna, save)).toEqual(answer);

    const late = { draftId, change: titles(draft, ""), ...basisOf(1) };
    await expect(saveDraftStage(anna, late)).rejects.toMatchObject({
      code: "CONFLICT",
    });
    await expect(
      saveDraftStage(kasia, { ...late, revision: 2 }),
    ).rejects.toMatchObject({ code: "CONFLICT" });
    expect((await readDraft(draftId))?.colors[0].title).toBe(
      "Sneakersy damskie Lavora wygodne",
    );
    // The same window after a lost answer, with newer data.
    expect(
      await saveDraftStage(anna, { ...late, lostSaveIds: [save.saveId] }),
    ).toMatchObject({ revision: 3 });
    expect((await readDraft(draftId))?.doneStages).not.toContain("titles");
  });

  it("refuses photos of another model", async () => {
    const { colors } = await savedDraft(draftId);
    await savedPhoto("foreign", { draftId: "draft-2" });
    const photos = colors.map(({ id, photoIds }) => ({ id, photoIds }));
    for (const photoId of ["foreign", photos[1].photoIds[0]])
      await expect(
        saveDraftStage(anna, {
          draftId,
          change: {
            stage: "photos",
            data: {
              colors: photos.map((color, index) =>
                index === 0
                  ? { ...color, photoIds: [...color.photoIds, photoId] }
                  : color,
              ),
            },
          },
          ...basisOf(),
        }),
      ).rejects.toMatchObject({ code: "INVALID" });
  });
});

it("accepts Gotowe only when nothing is missing", async () => {
  const { colors } = await savedDraft(draftId, { doneStages: [] });
  const [photoId] = colors[0].photoIds;
  await savedPhoto(photoId, { draftId, state: "uploading" });
  const done = { draftId, stage: "photos", done: true } as const;
  await expect(
    setStageDone(anna, { ...done, ...basisOf() }),
  ).rejects.toMatchObject({
    code: "INVALID",
    message: expect.stringContaining("bez pliku"),
  });
  await addPhotoVersion(photoId, {
    id: "cutout",
    kind: "cutout",
    path: `drafts/${photoId}/versions/cutout.png`,
  });
  expect(await setStageDone(anna, { ...done, ...basisOf() })).toMatchObject({
    revision: 2,
    doneStages: ["photos"],
  });
});

describe("Dane podstawowe", () => {
  const done = { draftId, stage: "basics", done: true } as const;

  it("need a code but no brand for Gotowe and before a color is put aside", async () => {
    const draft = await completeDraft(draftId, {
      brand: "",
      manufacturerCode: "",
      modelKey: "",
      doneStages: [],
    });
    const noCode = { code: "INVALID", message: expect.stringContaining("kod") };
    await expect(
      setStageDone(anna, { ...done, ...basisOf() }),
    ).rejects.toMatchObject(noCode);
    await expect(
      postponeColor(anna, {
        draftId,
        colorId: draft.colors[0].id,
        ...basisOf(),
      }),
    ).rejects.toMatchObject(noCode);

    const change = basicsChange(draft, { manufacturerCode: "777" });
    await saveDraftStage(anna, { draftId, change, ...basisOf() });
    expect(await setStageDone(anna, { ...done, ...basisOf(2) })).toMatchObject({
      doneStages: ["basics"],
    });
    expect(await readDraft(draftId)).toMatchObject({
      brand: "",
      modelKey: "|777",
    });
  });

  it("refuse Gotowe while another model has the brand and code, until the person confirms a separate one", async () => {
    const draft = await completeDraft(draftId, { doneStages: [] });
    const other = [{ id: "x", color: "szary", photoIds: [], title: "" }];
    await savedDraft("same-code", { colors: other });
    await savedDraft("other-code", {
      manufacturerCode: "999",
      modelKey: "lavora|999",
      colors: other,
    });
    const exists = {
      code: "INVALID",
      message: expect.stringContaining("już istnieje"),
    };
    const save = async (change: Partial<StageData<"basics">>, revision = 1) =>
      saveDraftStage(anna, {
        draftId,
        change: basicsChange(draft, change),
        ...basisOf(revision),
      });

    await expect(
      setStageDone(anna, { ...done, ...basisOf() }),
    ).rejects.toMatchObject(exists);
    await save({ separateModelKey: "lavora|14452" });
    await setStageDone(anna, { ...done, ...basisOf(2) });
    // Another code: the confirmation was for the old one, and autosave does not take "Gotowe" back.
    const saved = await save(
      { separateModelKey: "lavora|14452", manufacturerCode: "999" },
      3,
    );
    expect(saved.doneStages).toEqual(["basics"]);
    await expect(
      setStageDone(anna, { ...done, ...basisOf(4) }),
    ).rejects.toMatchObject(exists);
  });

  it("fill an empty producer at Gotowe: the one of the brand, or the default one without a brand", async () => {
    await adminDB
      .collection("products")
      .doc("lavora-1")
      .set({
        productType: "obuwie",
        creationStage: "done",
        brand: "Lavora",
        manufacturerCode: "1",
        responsibleProducer: { AL1: "Lavora sp. z o.o." },
      });
    // Autosave of a brand typed half way sets nothing.
    const typed = await completeDraft(draftId, {
      brand: "",
      responsibleProducer: undefined,
      doneStages: [],
    });
    const saved = await saveDraftStage(anna, {
      draftId,
      change: basicsChange(typed, { brand: "lav" }),
      ...basisOf(),
    });
    expect(saved.responsibleProducer).toBeUndefined();

    const DEFAULT = DEFAULT_ALLEGRO_RESPONSIBLE_PRODUCER_NAME;
    for (const [producer, brand, expected] of [
      [undefined, "lavora", "Lavora sp. z o.o."],
      [undefined, "", DEFAULT],
      [undefined, "Nieznana", undefined],
      ["Własny", "", "Własny"],
    ] as const) {
      await completeDraft(draftId, {
        brand,
        responsibleProducer: producer,
        doneStages: [],
      });
      const answer = await setStageDone(anna, { ...done, ...basisOf() });
      expect(answer.responsibleProducer).toBe(expected);
      expect((await readDraft(draftId))?.responsibleProducer).toBe(expected);
    }
  });
});

describe("a color put aside", () => {
  it("moves with its photos to one draft that waits for the model and cannot change what it inherits", async () => {
    const before = await savedDraft(draftId);
    const [color, ...others] = before.colors;
    const input = { draftId, colorId: color.id, ...basisOf() };
    const answer = await postponeColor(anna, input);
    expect(await postponeColor(anna, input)).toEqual(answer);

    const { newDraftId } = answer;
    expect((await readDraft(draftId))?.colors).toEqual(others);
    const postponed = await readDraft(newDraftId);
    expect(postponed).toMatchObject({
      revision: 1,
      waitsForDraft: draftId,
      colors: [color],
      parameters: before.parameters,
    });
    expect(postponed?.doneStages).toEqual(
      expect.arrayContaining(["parameters", "description"]),
    );
    const [photoId] = color.photoIds;
    expect((await readPhotos([photoId])).get(photoId)?.draftId).toBe(
      newDraftId,
    );
    // Somebody read the photo before the move.
    expect(await isPhotoInUse({ id: photoId, draftId })).toBe(true);

    if (!postponed) throw new Error("no draft");
    const basics = stageDataOf(postponed, "basics");
    for (const change of [
      { stage: "parameters", data: stageDataOf(postponed, "parameters") },
      {
        stage: "basics",
        data: {
          ...basics,
          basics: { ...basics.basics, sizingTableId: "another" },
        },
      },
      { stage: "basics", data: { ...basics, brand: "Inna" } },
    ] as const)
      await expect(
        saveDraftStage(anna, { draftId: newDraftId, change, ...basisOf() }),
      ).rejects.toMatchObject({ code: "INVALID" });
    await expect(
      postponeColor(anna, {
        draftId: newDraftId,
        colorId: color.id,
        ...basisOf(),
      }),
    ).rejects.toMatchObject({ code: "INVALID" });
  });

  it("gets the new brand and code of the model, and its open window is not the author", async () => {
    const draft = await completeDraft(draftId);
    const { colors, ...model } = draft;
    await savedDraft("waits", {
      ...model,
      lastSaveId: randomUUID(),
      waitsForDraft: draftId,
      colors: [{ id: "red", color: "czerwony", photoIds: [], title: "T" }],
    });
    const rename = {
      draftId,
      change: basicsChange(draft, { manufacturerCode: "999" }),
    };
    const open = { id: "waits", windowId: randomUUID() };
    await lockDraft(kasia, open);
    await expect(
      saveDraftStage(anna, { ...rename, ...basisOf() }),
    ).rejects.toMatchObject({ code: "INVALID" });

    await unlockDraft(kasia, open);
    await saveDraftStage(anna, { ...rename, ...basisOf() });
    const identity = { manufacturerCode: "999", modelKey: "lavora|999" };
    // A new brand or code takes back no "Gotowe".
    const changed = await readDraft(draftId);
    expect(changed).toMatchObject({ ...identity, revision: 2 });
    const other = await readDraft("waits");
    expect(other).toMatchObject({ ...identity, revision: 2 });
    expect(other?.lastSaveId).toBeUndefined();
    for (const saved of [changed, other])
      expect(saved?.doneStages).toEqual(model.doneStages);

    // "Zmień" changes only colors: one of the color put aside is refused, and a new one takes back Tytuł.
    const recolor = (first: string, revision: number) => ({
      draftId,
      colors: colors.map(({ id, color, shade, additionalColor }, index) =>
        index === 0
          ? { id, color: first }
          : { id, color, shade, additionalColor },
      ),
      ...basisOf(revision),
    });
    await expect(
      changeIdentity(anna, recolor("czerwony", 2)),
    ).rejects.toMatchObject({
      code: "INVALID",
      message: expect.stringContaining("czerwony"),
    });
    await changeIdentity(anna, recolor("biały", 2));
    expect((await readDraft(draftId))?.doneStages).not.toContain("titles");
  });

  it("has to be deleted before the model, which goes with its photos and files", async () => {
    const { colors } = await savedDraft(draftId);
    const [photoId] = colors[0].photoIds;
    await savedPhoto("removed", { draftId });
    await savedDraft("waits", { waitsForDraft: draftId, colors: [] });
    await expect(deleteDraft(anna, { draftId })).rejects.toMatchObject({
      code: "INVALID",
    });
    expect(await hasFile(photoId)).toBe(true);

    await deleteDraft(anna, { draftId: "waits" });
    await deleteDraft(anna, { draftId });
    expect(await readDraft(draftId)).toBeNull();
    expect((await readPhotos([photoId, "removed"])).size).toBe(0);
    expect([await hasFile(photoId), await hasFile("removed")]).toEqual([
      false,
      false,
    ]);
  });
});

describe("versions of a photo", () => {
  it("are added once, and a cutout does not replace the file a person chose", async () => {
    const version = (id: string, kind: "cutout" | "replaced") => ({
      id,
      kind,
      path: `drafts/p/versions/${id}.png`,
    });
    await savedPhoto("p", { state: "failed", failure: "Błąd" });
    await addPhotoVersion("p", version("cut", "cutout"));
    await addPhotoVersion("p", version("own", "replaced"));
    await addPhotoVersion("p", version("cut", "cutout"));
    const photo = (await readPhotos(["p"])).get("p");
    expect(photo).toMatchObject({ state: "ready", versionId: "own" });
    expect(photo?.versions).toHaveLength(2);
    expect(photo?.failure).toBeUndefined();
    expect(await addPhotoVersion("gone", version("cut", "cutout"))).toBe(
      "no_photo",
    );
  });

  it("of AI make one photo with the same id, never over another one", async () => {
    const { colors } = await savedDraft(draftId);
    const input = (id: string) => ({
      id,
      draftId,
      fileName: "ai.png",
      thumbPath: `drafts/${id}/thumb.jpg`,
      version: {
        id: "ai-1",
        kind: "ai" as const,
        path: `drafts/${id}/versions/ai-1.png`,
      },
      ai: { kind: "thumb" as const, format: "square" as const },
    });
    const photo = await createAiPhoto(anna, input("ai"));
    expect(photo).toMatchObject({ state: "ready", versionId: "ai-1" });
    expect(photo.rawPath).toBeUndefined();
    expect(await createAiPhoto(anna, input("ai"))).toEqual(photo);
    await expect(
      createAiPhoto(anna, input(colors[0].photoIds[0])),
    ).rejects.toMatchObject({ code: "INVALID" });
    await expect(createAiPhoto(kasia, input("ai-2"))).rejects.toMatchObject({
      code: "CONFLICT",
    });
  });
});
