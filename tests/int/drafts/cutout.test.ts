import { randomUUID } from "node:crypto";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { POST as jobRoute } from "@/app/api/jobs/background-actions/route";
import { stopAction } from "@/modules/background-actions/server/service";
import {
  requestCutout,
  restoreCutout,
  retryCutout,
} from "@/modules/drafts/server/cutout";
import {
  deleteDraft,
  postponeColor,
  saveDraftStage,
} from "@/modules/drafts/server/drafts";
import { deleteImport, saveImport } from "@/modules/drafts/server/imports";
import { lockDraft } from "@/modules/drafts/server/lock";
import { addPhotoVersion } from "@/modules/drafts/server/photos";
import { versionPathOf } from "@/modules/drafts/server/storage";
import {
  draftPhotos,
  newPhotoDocument,
  photoImports,
  readPhotos,
} from "@/modules/drafts/server/store";
import { confirmReplacement } from "@/modules/drafts/server/uploads";
import type { Actor } from "@/server/auth/permissions";
import { getAction } from "@/server/background-actions/service";
import { readItems } from "@/server/background-actions/store";
import { adminStorage } from "@/server/firebase";
import { panelUser } from "../../drivers/ai";
import { basisOf, cardOf, savedDraft, savedPhoto } from "../../drivers/drafts";
import { fake } from "../../drivers/fakeServices";
import { isolateTests } from "../../support/intTests";
import { signedQstashRequest } from "../../support/qstash";
import { callRouteWithRequest } from "../../support/route";

isolateTests();

// QStash drops the connection in int tests, so the tests deliver the messages themselves.
const JOB_URL = "http://localhost:3000/api/jobs/background-actions";
const RAW = Buffer.from("raw photo");

let anna: Actor;
let kasia: Actor;
/** A new one for every test: the locks of the drafts stay in Redis. */
let importId: string;
let actionId: string;

beforeEach(async () => {
  anna = await panelUser("Anna");
  kasia = await panelUser("Kasia");
  importId = randomUUID();
  actionId = `cutout-${importId}`;
});

afterEach(() => {
  vi.useRealTimers();
});

/** An import with these photos in one group, uploaded and not processed yet. */
async function importWith(...names: string[]): Promise<string[]> {
  const ids = names.map((name) => `${name}-${randomUUID()}`);
  for (const id of ids) {
    const rawPath = `drafts/${id}/raw.jpg`;
    await adminStorage
      .bucket()
      .file(rawPath)
      .save(RAW, { contentType: "image/jpeg", resumable: false });
    await draftPhotos()
      .doc(id)
      .set(
        newPhotoDocument({
          importId,
          fileName: "shoe.jpg",
          takenAt: "2026-12-16T12:00:00.000Z",
          rawPath,
          thumbPath: `drafts/${id}/thumb.jpg`,
          versions: [],
          state: "uploading",
          updatedAt: "2026-12-16T12:00:00.000Z",
        }),
      );
  }
  await saveGroup(ids);
  return ids;
}

async function saveGroup(photoIds: string[]) {
  const now = "2026-12-16T13:05:00.000Z";
  await photoImports()
    .doc(importId)
    .set({
      revision: 1,
      cards: [
        {
          id: "card",
          brand: "",
          manufacturerCode: "",
          decision: null,
          groups: [{ id: "group", color: "", photoIds }],
        },
      ],
      createdAt: now,
      createdBy: "someone",
      updatedAt: now,
      updatedBy: "someone",
    });
}

async function photo(id: string) {
  const found = (await readPhotos([id])).get(id);
  if (!found) throw new Error(`no photo ${id}`);
  return found;
}

async function item(key: string) {
  const found = (await readItems(actionId)).find((i) => i.key === key);
  if (!found) throw new Error(`no item ${key}`);
  return found;
}

/** Delivers the next message of each photo when it is due, as QStash does. */
async function run(...keys: string[]) {
  for (const key of keys) {
    const due = (await item(key)).nextAttemptAt;
    if (due !== undefined && due > Date.now()) {
      if (!vi.isFakeTimers()) vi.useFakeTimers({ toFake: ["Date"] });
      vi.setSystemTime(due);
    }
    const response = await callRouteWithRequest(
      jobRoute,
      signedQstashRequest(JOB_URL, {
        kind: "item",
        actionId,
        type: "drafts.cutout",
        key,
      }),
    );
    expect(response.status).toBe(200);
  }
}

const serviceCalls = () => fake.requests.filter(({ url }) => url === "/cutout");

async function resultOf(id: string): Promise<Buffer | null> {
  const file = adminStorage
    .bucket()
    .file(versionPathOf(id, "cutout", "image/jpeg"));
  const [exists] = await file.exists();
  return exists ? (await file.download())[0] : null;
}

const replace = (id: string) =>
  addPhotoVersion(id, {
    id: "by-hand",
    kind: "replaced",
    path: versionPathOf(id, "by-hand", "image/jpeg"),
  });

describe("the cutout of uploaded photos", () => {
  it("cuts out every photo in one action per import, also when they come one by one (K1, K5)", async () => {
    const [first, second] = await importWith("first", "second");
    const [ai] = await importWith("ai");
    await draftPhotos()
      .doc(ai)
      .update({ ai: { kind: "use", format: "square" } });
    // Right after the upload a photo is in no group yet, and it has to be done all the same.
    await saveGroup([]);

    await requestCutout(anna, [first, ai]);
    await requestCutout(anna, [second]);

    expect(await getAction(actionId)).toMatchObject({
      title: "Usuwanie tła: import 16.12, 14:05",
      total: 2,
    });
    expect((await photo(first)).state).toBe("processing");
    await run(first, second);

    expect(await photo(first)).toMatchObject({
      state: "ready",
      versionId: "cutout",
      versions: [{ id: "cutout", kind: "cutout" }],
    });
    expect(await resultOf(first)).toEqual(RAW);
    const target = new URL(String(serviceCalls()[0]?.body.target));
    expect(target.searchParams.get("X-Goog-SignedHeaders")).toBe(
      "content-type;host",
    );
    expect(target.searchParams.get("X-Goog-Expires")).toBe("900");
    expect(serviceCalls()).toHaveLength(2);
  });

  it("fails a refused photo at once, and replacing or removing it closes the error (K11, K14)", async () => {
    const [replaced, removed, waiting] = await importWith(
      "replaced",
      "removed",
      "waiting",
    );
    fake.mode.cutout = "no_subject";
    // The third photo keeps the action running: errors are fixed while an import is still processed.
    await requestCutout(anna, [replaced, removed, waiting]);
    await run(replaced, removed);

    const reason = "Nie udało się znaleźć buta na zdjęciu.";
    expect(await photo(replaced)).toMatchObject({
      state: "failed",
      failure: reason,
    });
    expect(await item(replaced)).toMatchObject({
      state: "data_error",
      reason,
      fix: {
        label: "Otwórz zdjęcie",
        href: `/admin-panel/drafts/import/${importId}`,
      },
    });

    await adminStorage
      .bucket()
      .file(versionPathOf(replaced, "by-hand", "image/jpeg"))
      .save(RAW, { resumable: false });
    await confirmReplacement(anna, {
      photoId: replaced,
      versionId: "by-hand",
      contentType: "image/jpeg",
    });
    await saveImport(anna, {
      importId,
      cards: [
        cardOf("card", [], {
          groups: [{ id: "group", color: "", photoIds: [replaced] }],
        }),
      ],
      ...basisOf(),
    });
    // The third photo was taken out while it waited: its refusal is nobody's error any more.
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(Date.now() + 2 * 60_000);
    await run(replaced, removed, waiting);

    expect(await item(replaced)).toMatchObject({
      state: "succeeded",
      result: { text: "Podmienione ręcznie" },
    });
    for (const id of [removed, waiting])
      expect(await item(id)).toMatchObject({
        state: "succeeded",
        result: { text: "Zdjęcie usunięte" },
      });
    expect((await getAction(actionId))?.state).toBe("succeeded");
    expect(serviceCalls()).toHaveLength(3);
  });

  it("closes the error when a failed photo is taken out of a color, or its import is deleted (K14)", async () => {
    const draftId = randomUUID();
    const draft = await savedDraft(draftId);
    const [removed] = draft.colors[0].photoIds;
    await savedPhoto(removed, { draftId, state: "processing" });
    const [deleted] = await importWith("deleted");
    fake.mode.cutout = "no_subject";
    await requestCutout(anna, [removed, deleted]);
    await run(deleted);
    actionId = `cutout-${draftId}`;
    await run(removed);

    await saveDraftStage(anna, {
      draftId,
      change: {
        stage: "photos",
        data: {
          colors: draft.colors.map(({ id, photoIds }) => ({
            id,
            photoIds: photoIds.filter((photoId) => photoId !== removed),
          })),
        },
      },
      ...basisOf(),
    });
    await run(removed);
    expect((await getAction(actionId))?.state).toBe("succeeded");

    await deleteImport(anna, { importId });
    actionId = `cutout-${importId}`;
    await run(deleted);
    expect((await getAction(actionId))?.state).toBe("succeeded");
    expect(serviceCalls()).toHaveLength(2);
  });

  it("keeps the refusal that comes before the place of the photo is saved (K11)", async () => {
    const [id] = await importWith("quick");
    await saveGroup([]);
    fake.mode.cutout = "no_subject";
    await requestCutout(anna, [id]);
    await run(id);
    expect((await item(id)).state).toBe("data_error");
  });

  it("closes the error of a photo replaced during the last attempt (K14)", async () => {
    const [id] = await importWith("late");
    fake.mode.cutout = "busy";
    await requestCutout(anna, [id]);
    await run(id, id);
    fake.beforeCutout = async () => {
      await replace(id);
    };
    await run(id);

    expect(await item(id)).toMatchObject({
      state: "succeeded",
      result: { text: "Podmienione ręcznie" },
    });
  });

  it("closes the error of a photo whose color was put aside or whose model was deleted (K14)", async () => {
    const draftId = randomUUID();
    const draft = await savedDraft(draftId);
    const [color, other] = draft.colors;
    const [moved] = color.photoIds;
    const [deleted] = other.photoIds;
    for (const id of [moved, deleted])
      await savedPhoto(id, { draftId, state: "processing" });
    fake.mode.cutout = "no_subject";
    await requestCutout(anna, [moved, deleted]);
    actionId = `cutout-${draftId}`;
    await run(moved, deleted);

    const { newDraftId } = await postponeColor(anna, {
      draftId,
      colorId: color.id,
      ...basisOf(),
    });
    fake.mode.cutout = "ok";
    await retryCutout(anna, { photoId: moved });
    await run(moved);
    expect((await photo(moved)).state).toBe("ready");
    expect((await item(moved)).state).toBe("succeeded");

    await deleteDraft(anna, { draftId: newDraftId });
    await deleteDraft(anna, { draftId });
    await run(deleted);
    expect((await getAction(actionId))?.state).toBe("succeeded");
    expect(serviceCalls()).toHaveLength(3);
  });

  it("tries a busy service again after 1 and 5 minutes (K11)", async () => {
    const [id] = await importWith("busy");
    fake.mode.cutout = "busy";
    await requestCutout(anna, [id]);

    for (const delay of [60_000, 300_000]) {
      await run(id);
      const waiting = await item(id);
      expect(waiting).toMatchObject({
        state: "retrying",
        reason: "Usługa usuwania tła jest zajęta.",
      });
      // The clock of the attempt may move a little between the failure and this read.
      expect((waiting.nextAttemptAt ?? 0) - Date.now()).toBeGreaterThan(
        delay - 5_000,
      );
    }
    await run(id);

    expect((await item(id)).state).toBe("transient_error");
    expect((await photo(id)).state).toBe("processing");
    expect(serviceCalls()).toHaveLength(3);
  });

  it("takes a result whose answer got lost instead of asking again (K12)", async () => {
    const [id] = await importWith("lost");
    fake.mode.cutout = "lost";
    await requestCutout(anna, [id]);
    await run(id);
    expect((await item(id)).state).toBe("retrying");
    expect((await photo(id)).state).toBe("processing");

    await run(id);

    expect((await item(id)).state).toBe("succeeded");
    expect(await photo(id)).toMatchObject({
      state: "ready",
      versionId: "cutout",
    });
    expect(serviceCalls()).toHaveLength(1);
  });

  it("keeps a file that replaced the photo while it was processed, and can go back (K8)", async () => {
    const [cut, refused] = await importWith("cut", "refused");
    await requestCutout(anna, [cut, refused]);

    fake.beforeCutout = async () => {
      await replace(cut);
    };
    await run(cut);
    expect(await photo(cut)).toMatchObject({
      state: "ready",
      versionId: "by-hand",
      versions: [{ id: "by-hand" }, { id: "cutout" }],
    });

    fake.mode.cutout = "no_subject";
    fake.beforeCutout = async () => {
      await replace(refused);
    };
    await run(refused);
    expect((await photo(refused)).state).toBe("ready");
    expect(await item(refused)).toMatchObject({
      state: "succeeded",
      result: { text: "Podmienione ręcznie" },
    });

    expect(await restoreCutout(anna, { photoId: cut })).toMatchObject({
      versionId: "cutout",
    });
    await expect(
      restoreCutout(anna, { photoId: refused }),
    ).rejects.toMatchObject({ code: "INVALID" });
  });

  it("runs a photo once on a double 'Ponów', and says so when 'Zatrzymaj' skipped it (K13)", async () => {
    const [failed, skipped] = await importWith("failed", "skipped");
    fake.mode.cutout = "no_subject";
    await requestCutout(anna, [failed, skipped]);
    await run(failed);
    await stopAction(anna, { actionId });

    await Promise.all([
      retryCutout(anna, { photoId: failed }),
      retryCutout(anna, { photoId: failed }),
    ]);
    fake.mode.cutout = "ok";
    await run(failed, failed);

    expect(await item(failed)).toMatchObject({ state: "succeeded" });
    expect((await photo(failed)).state).toBe("ready");
    expect(serviceCalls()).toHaveLength(2);
    await expect(retryCutout(anna, { photoId: skipped })).rejects.toMatchObject(
      {
        code: "INVALID",
        message: expect.stringContaining("Uruchom pominięte"),
      },
    );
  });

  it("puts a photo added in the card into the action of its model, under the lock of that model (K5, K10)", async () => {
    const draftId = randomUUID();
    const id = `added-${randomUUID()}`;
    const [first, ...rest] = (await savedDraft(draftId)).colors;
    // The card has saved its place already.
    await savedDraft(draftId, {
      colors: [{ ...first, photoIds: [...first.photoIds, id] }, ...rest],
    });
    await savedPhoto(id, { draftId, state: "uploading" });
    actionId = `cutout-${draftId}`;
    fake.mode.cutout = "no_subject";

    await requestCutout(anna, [id]);
    await run(id);

    expect((await getAction(actionId))?.title).toBe(
      "Usuwanie tła: Lavora 14452",
    );
    expect((await item(id)).fix?.href).toBe(
      `/admin-panel/drafts/${draftId}?stage=photos`,
    );
    await lockDraft(kasia, { id: draftId });
    await expect(retryCutout(anna, { photoId: id })).rejects.toMatchObject({
      code: "CONFLICT",
    });
    expect((await photo(id)).state).toBe("failed");
  });

  it("refuses 'Ponów' and 'Przywróć' while somebody else edits (K10)", async () => {
    const [id] = await importWith("locked");
    await requestCutout(anna, [id]);
    await run(id);
    await replace(id);
    await lockDraft(kasia, { id: importId });

    for (const call of [retryCutout, restoreCutout])
      await expect(call(anna, { photoId: id })).rejects.toMatchObject({
        code: "CONFLICT",
      });
    expect((await photo(id)).versionId).toBe("by-hand");
    expect(serviceCalls()).toHaveLength(1);
  });

  it("leaves photos raw and ready without the address of the service (K18)", async () => {
    const [id] = await importWith("raw");
    const address = process.env.CUTOUT_SERVICE_URL;
    delete process.env.CUTOUT_SERVICE_URL;
    try {
      await requestCutout(anna, [id]);
    } finally {
      process.env.CUTOUT_SERVICE_URL = address;
    }

    const raw = await photo(id);
    expect(raw.state).toBe("ready");
    expect(raw.versions).toEqual([]);
    expect(await getAction(actionId)).toBeNull();
  });
});
