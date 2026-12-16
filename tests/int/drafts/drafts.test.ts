import { randomUUID } from "node:crypto";
import { beforeEach, describe, expect, it } from "vitest";
import type { StageData } from "@/modules/drafts/schemas";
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
import type { Actor } from "@/server/auth/permissions";
import { panelUser } from "../../drivers/ai";
import { basisOf, hasFile, savedDraft, savedPhoto } from "../../drivers/drafts";
import { isolateTests } from "../../support/intTests";

isolateTests();

const draftId = "draft-1";
let anna: Actor;
let kasia: Actor;
beforeEach(async () => {
  anna = await panelUser("Anna");
  kasia = await panelUser("Kasia");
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
    const { colors, ...model } = await savedDraft(draftId);
    const waiting = {
      ...model,
      lastSaveId: randomUUID(),
      waitsForDraft: draftId,
      colors: [{ id: "red", color: "czerwony", photoIds: [], title: "T" }],
    };
    await savedDraft("waits", waiting);
    await savedDraft("same-code", {
      manufacturerCode: "999",
      modelKey: "lavora|999",
      colors: [{ id: "x", color: "szary", photoIds: [], title: "" }],
    });
    const change = (code: string, first: string, separate = false) => ({
      draftId,
      brand: "Lavora",
      manufacturerCode: code,
      colors: colors.map(({ id, color, shade, additionalColor }, index) =>
        index === 0
          ? { id, color: first }
          : { id, color, shade, additionalColor },
      ),
      separate,
      ...basisOf(),
    });

    for (const [input, reason] of [
      [change("14453", "czerwony"), "czerwony"],
      [change("999", "biały"), "osobny"],
    ] as const)
      await expect(changeIdentity(anna, input)).rejects.toMatchObject({
        code: "INVALID",
        message: expect.stringContaining(reason),
      });
    const open = { id: "waits", windowId: randomUUID() };
    await lockDraft(kasia, open);
    await expect(
      changeIdentity(anna, change("999", "biały", true)),
    ).rejects.toMatchObject({ code: "INVALID" });

    await unlockDraft(kasia, open);
    await changeIdentity(anna, change("999", "biały", true));
    const identity = { manufacturerCode: "999", modelKey: "lavora|999" };
    const changed = await readDraft(draftId);
    expect(changed).toMatchObject({ ...identity, revision: 2 });
    expect(changed?.colors[0]).toEqual({
      id: colors[0].id,
      color: "biały",
      photoIds: colors[0].photoIds,
      title: colors[0].title,
    });
    const other = await readDraft("waits");
    expect(other).toMatchObject({ ...identity, revision: 2 });
    expect(other?.lastSaveId).toBeUndefined();
    for (const draft of [changed, other])
      expect(draft?.doneStages).not.toContain("titles");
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
