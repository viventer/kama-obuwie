import "server-only";

import { FieldValue } from "firebase-admin/firestore";
import { z } from "zod";
import { callCutoutService } from "@/integrations/cutout/client";
import { type Actor, authorize } from "@/server/auth/permissions";
import { DataError } from "@/server/background-actions/errors";
import {
  addActionItems,
  getAction,
  getActionItems,
  getActiveItems,
  getFailedActions,
} from "@/server/background-actions/service";
import type {
  ActionSummary,
  BackgroundOperation,
  ItemFix,
  PerformResult,
} from "@/server/background-actions/types";
import { getCutoutServiceUrl } from "@/server/env";
import { AppError, logError } from "@/server/errors";
import { adminDB, adminStorage } from "@/server/firebase";
import type { CutoutPhoto } from "../action-schemas";
import { CUTOUT_ACTION_TYPE, cutoutActionId } from "../cutoutState";
import { draftName } from "../modelKey";
import type { DraftPhoto, DraftPhotoWithId } from "../schemas";
import type { DraftPhotoView } from "../types";
import { preparePhotoChange } from "./documents";
import { requireLock } from "./lock";
import { addPhotoVersion, isPhotoInUse } from "./photos";
import { fileExists, versionPathOf, withUrls } from "./storage";
import {
  draftPhotos,
  photoOf,
  readDraft,
  readImport,
  readPhotos,
} from "./store";

// F1b: removing the background of uploaded photos, one F9 item per photo.

/** One per photo: a repeated attempt replaces the version and writes the same file. */
const VERSION_ID = "cutout";
const resultPathOf = (photoId: string) =>
  versionPathOf(photoId, VERSION_ID, "image/jpeg");

const REMOVED: PerformResult = { text: "Zdjęcie usunięte" };
const REPLACED: PerformResult = { text: "Podmienione ręcznie" };

const REJECTIONS = {
  no_subject: "Nie udało się znaleźć buta na zdjęciu.",
  unreadable: "Nie da się odczytać pliku zdjęcia.",
  too_large: "Zdjęcie jest za duże: najwyżej 60 megapikseli.",
};

const STOPPED =
  "Obróbka tego zdjęcia jest zatrzymana. Uruchom pominięte w „Akcjach w tle” albo podmień zdjęcie.";

const readPhoto = async (id: string) => (await readPhotos([id])).get(id);

const isReplaced = (photo: DraftPhotoWithId) =>
  photo.versions.find(({ id }) => id === photo.versionId)?.kind === "replaced";

const hasCutout = (photo: DraftPhotoWithId) =>
  photo.versions.some(({ id }) => id === VERSION_ID);

const change = (fields: Partial<Pick<DraftPhoto, "state" | "versionId">>) => ({
  ...fields,
  failure: FieldValue.delete(),
  updatedAt: new Date().toISOString(),
});

// ---------- One item ----------

/** Valid for 15 minutes. Whoever has the address can use it, so it never goes to a log or to a reason. */
async function signedUrl(
  path: string,
  action: "read" | "write",
): Promise<string> {
  const [url] = await adminStorage
    .bucket()
    .file(path)
    .getSignedUrl({
      version: "v4",
      action,
      expires: Date.now() + 15 * 60_000,
      ...(action === "write" ? { contentType: "image/jpeg" } : {}),
    });
  return url;
}

/** Ends the item of a photo whose result is in Storage. Repeatable. */
async function saveResult(photoId: string): Promise<PerformResult> {
  const path = resultPathOf(photoId);
  const saved = await addPhotoVersion(photoId, {
    id: VERSION_ID,
    kind: "cutout",
    path,
  });
  if (saved === "added") return {};
  await adminStorage.bucket().file(path).delete({ ignoreNotFound: true });
  return REMOVED;
}

/** "Otwórz zdjęcie": the card of the model, or the import while the model is not approved. */
function fixOf({ draftId, importId }: DraftPhotoWithId): ItemFix {
  return {
    key: draftId ? `draft-${draftId}` : `import-${importId}`,
    label: "Otwórz zdjęcie",
    href: draftId
      ? `/admin-panel/drafts/${draftId}?stage=photos`
      : `/admin-panel/drafts/import/${importId}`,
  };
}

/** The browser saves the place of a photo right after the upload, but a refusal can come sooner. */
const PLACING_MS = 60_000;

/**
 * Saves why the service refused the photo, unless somebody replaced the file in the meantime. A photo that was removed
 * meanwhile is nobody's error.
 */
async function reject(
  photoId: string,
  reason: string,
  isFirstRun: boolean,
): Promise<PerformResult> {
  const ref = draftPhotos().doc(photoId);
  const photo = await adminDB.runTransaction(async (transaction) => {
    const doc = await transaction.get(ref);
    if (!doc.exists) return null;
    const found = photoOf(doc);
    if (found.state !== "ready")
      transaction.update(ref, {
        state: "failed",
        failure: reason,
        updatedAt: new Date().toISOString(),
      });
    return found;
  });
  if (!photo) return REMOVED;
  if (photo.state === "ready") return REPLACED;
  // `updatedAt` is still the start of the cutout.
  const isPlacing =
    isFirstRun && Date.now() - Date.parse(photo.updatedAt) < PLACING_MS;
  if (!isPlacing && (await isRemoved(photo))) return REMOVED;
  throw new DataError(reason, fixOf(photo));
}

/**
 * Taken out of the model or the import. Not in a model that was published: there a photo added in "Popraw" is in no
 * color until the correction is saved.
 */
async function isRemoved(photo: DraftPhotoWithId): Promise<boolean> {
  if (await isPhotoInUse(photo)) return false;
  const draft = photo.draftId ? await readDraft(photo.draftId) : null;
  return !draft?.publication;
}

/** The result of a photo that does not need the service, or null. */
async function resultWithoutService(
  photo: DraftPhotoWithId | undefined,
  isFirstRun: boolean,
): Promise<PerformResult | null> {
  if (!photo) return REMOVED;
  if (isReplaced(photo)) return REPLACED;
  // Right after the upload a photo is in no color and no group yet, and it has to be done all the same.
  return !isFirstRun && (await isRemoved(photo)) ? REMOVED : null;
}

export const cutoutOperation: BackgroundOperation = {
  type: CUTOUT_ACTION_TYPE,
  label: "Usuwanie tła",
  itemNoun: ["zdjęcie", "zdjęcia", "zdjęć"],
  settings: z.object({}),
  parallelism: 5,

  async perform(item, context) {
    const photo = await readPhoto(item.key);
    const isFirstRun = context.attempt === 1 && !item.retriedBy;
    const early = await resultWithoutService(photo, isFirstRun);
    if (!photo || early) return early ?? REMOVED;
    if (photo.ai || !photo.rawPath) return {};

    const [source, target] = await Promise.all([
      signedUrl(photo.rawPath, "read"),
      signedUrl(resultPathOf(photo.id), "write"),
    ]);
    const result = await callCutoutService({
      source,
      target,
      signal: context.signal,
    }).catch(async (error: unknown) => {
      // `settleCutout` leaves a running item alone, so a photo replaced or removed meanwhile is nobody's error here.
      const late = await resultWithoutService(
        await readPhoto(item.key),
        isFirstRun,
      );
      if (!late) throw error;
      return { status: "not_needed" as const, late };
    });
    if (result.status === "not_needed") return result.late;
    if (result.status === "rejected")
      return reject(photo.id, REJECTIONS[result.reason], isFirstRun);
    return saveResult(photo.id);
  },

  async verify(item) {
    if (!(await fileExists(resultPathOf(item.key))))
      return { status: "not_done" };
    return { status: "done", result: await saveResult(item.key) };
  },
};

// ---------- Starting ----------

/**
 * Moves the photos that still need the cutout to `state` and returns them. A transaction, so a photo that became ready
 * in the meantime stays ready.
 */
async function startPhotos(
  photoIds: string[],
  state: "processing" | "ready",
): Promise<DraftPhotoWithId[]> {
  if (photoIds.length === 0) return [];
  const refs = [...new Set(photoIds)].map((id) => draftPhotos().doc(id));
  return adminDB.runTransaction(async (transaction) => {
    const docs = await transaction.getAll(...refs);
    const waiting = docs
      .filter((doc) => doc.exists)
      .map(photoOf)
      .filter(
        (photo) => !photo.ai && photo.state !== "ready" && !hasCutout(photo),
      );
    for (const photo of waiting)
      transaction.update(draftPhotos().doc(photo.id), change({ state }));
    return waiting;
  });
}

/**
 * Photo id → failed action, for photos added in a card. Their action is named after the model, and "Odłóż kolor" takes
 * them to another one, so the error would stay in the old action. The action of an import stays the same.
 */
async function findErrors(
  photos: DraftPhotoWithId[],
): Promise<Map<string, string>> {
  const found = new Map<string, string>();
  const ids = new Set(
    photos.filter(({ importId }) => !importId).map(({ id }) => id),
  );
  if (ids.size === 0) return found;
  for (const { id } of await getFailedActions(cutoutOperation.type))
    for (const { key, state } of await getActionItems(id))
      if (
        ids.has(key) &&
        (state === "data_error" || state === "transient_error")
      )
        found.set(key, id);
  return found;
}

function byAction(
  photos: DraftPhotoWithId[],
  errors: ReadonlyMap<string, string> = new Map(),
): Map<string, DraftPhotoWithId[]> {
  const groups = new Map<string, DraftPhotoWithId[]>();
  for (const photo of photos) {
    const id = errors.get(photo.id) ?? cutoutActionId(photo);
    groups.set(id, [...(groups.get(id) ?? []), photo]);
  }
  return groups;
}

const IMPORT_TIME = new Intl.DateTimeFormat("pl-PL", {
  timeZone: "Europe/Warsaw",
  day: "2-digit",
  month: "2-digit",
  hour: "2-digit",
  minute: "2-digit",
});

/** Only the first call of an action keeps its title. An approved import may be gone: then the model names it. */
async function titleOf({
  importId,
  draftId,
}: DraftPhotoWithId): Promise<string> {
  const created = importId
    ? (await readImport(importId))?.createdAt
    : undefined;
  if (created)
    return `Usuwanie tła: import ${IMPORT_TIME.format(new Date(created))}`;
  const draft = draftId ? await readDraft(draftId) : null;
  return draft ? `Usuwanie tła: ${draftName(draft)}` : "Usuwanie tła";
}

/**
 * Null when every photo has an active item already. They are left out, because a photo that moved to another model
 * may still run in the action of the old one, and F9 would refuse the whole list.
 */
async function addToAction(
  actor: Actor,
  actionId: string,
  photos: DraftPhotoWithId[],
): Promise<ActionSummary | null> {
  const active = await getActiveItems(cutoutOperation.type);
  const idle = photos.filter(({ id }) => !active[id]);
  if (idle.length === 0) return null;
  return addActionItems(actor, cutoutOperation, {
    id: actionId,
    title: await titleOf(idle[0]),
    items: idle.map(({ id, fileName }) => ({ key: id, name: fileName })),
    settings: {},
  });
}

/**
 * Removes the background of uploaded photos; every upload calls it. Skips photos that are ready, that have a cutout and
 * AI photos. A failed start of the action does not fail the upload: the card then offers "Ponów". Without the address of
 * the service (only outside production) a photo is ready with its raw file.
 */
export async function requestCutout(
  actor: Actor,
  photoIds: string[],
): Promise<void> {
  authorize(actor, "panel.access");
  const withService = getCutoutServiceUrl() !== undefined;
  const photos = await startPhotos(
    photoIds,
    withService ? "processing" : "ready",
  );
  if (!withService) return;
  for (const [actionId, group] of byAction(photos)) {
    try {
      await addToAction(actor, actionId, group);
    } catch (error) {
      logError("drafts.requestCutout", error, actionId);
    }
  }
}

/** For the two buttons of the card: the photo, when this person holds the lock of where it is now. */
async function lockedPhoto(
  actor: Actor,
  photoId: string,
): Promise<DraftPhotoWithId> {
  const photo = await readPhoto(photoId);
  const owner = photo?.draftId ?? photo?.importId;
  if (!photo || !owner)
    throw new AppError("NOT_FOUND", "Tego zdjęcia już nie ma.");
  await requireLock(actor, owner);
  return photo;
}

async function viewOf(photoId: string): Promise<DraftPhotoView> {
  const photo = await readPhoto(photoId);
  if (!photo) throw new AppError("NOT_FOUND", "Tego zdjęcia już nie ma.");
  return withUrls(photo);
}

/** "Ponów". Unlike after an upload, a start that did not happen is a refusal. */
export async function retryCutout(
  actor: Actor,
  { photoId }: CutoutPhoto,
): Promise<DraftPhotoView> {
  authorize(actor, "panel.access");
  const { state } = await lockedPhoto(actor, photoId);
  if (state === "uploading")
    throw new AppError("INVALID", "To zdjęcie jeszcze się wgrywa.");
  const withService = getCutoutServiceUrl() !== undefined;
  const [photo] = await startPhotos(
    [photoId],
    withService ? "processing" : "ready",
  );
  if (!photo || !withService) return viewOf(photoId);

  let action: ActionSummary | null;
  try {
    const errors = await findErrors([photo]);
    const actionId = errors.get(photoId) ?? cutoutActionId(photo);
    action = await addToAction(actor, actionId, [photo]);
  } catch (error) {
    if (error instanceof AppError) throw error;
    logError("drafts.retryCutout", error, photoId);
    throw new AppError(
      "EXTERNAL",
      "Nie udało się zlecić usuwania tła. Spróbuj ponownie.",
    );
  }
  // F9 does not start an item that "Zatrzymaj" skipped. A photo without an active item that is not processing any more
  // was quicker than this check.
  if (
    action?.counts.skipped &&
    !(await getActiveItems(cutoutOperation.type))[photoId] &&
    (await readPhoto(photoId))?.state === "processing"
  )
    throw new AppError("INVALID", STOPPED);
  return viewOf(photoId);
}

/** "Przywróć automatyczne wycięcie": back from the replaced file. */
export async function restoreCutout(
  actor: Actor,
  { photoId }: CutoutPhoto,
): Promise<DraftPhotoView> {
  authorize(actor, "panel.access");
  const photo = await lockedPhoto(actor, photoId);
  if (!hasCutout(photo))
    throw new AppError(
      "INVALID",
      "To zdjęcie nie ma automatycznego wycięcia do przywrócenia.",
    );
  await preparePhotoChange(actor, photo);
  const ref = draftPhotos().doc(photoId);
  await adminDB.runTransaction(async (transaction) => {
    if (!(await transaction.get(ref)).exists)
      throw new AppError("NOT_FOUND", "Tego zdjęcia już nie ma.");
    transaction.update(ref, change({ state: "ready", versionId: VERSION_ID }));
  });
  return viewOf(photoId);
}

/**
 * After a photo with an error was replaced or removed: runs its item again, which ends without the service, so the error
 * leaves "Akcje w tle". Never throws, the change of the photo is saved already. Also for a running action, because an
 * import is often still running when somebody fixes its first photo. A photo whose document the caller has deleted
 * comes as it was, not as an id.
 */
export async function settleCutout(
  actor: Actor,
  photos: Array<string | DraftPhotoWithId>,
): Promise<void> {
  try {
    authorize(actor, "panel.access");
    const read = await readPhotos(
      photos.filter((photo) => typeof photo === "string"),
    );
    // Only these can have an error: not finished, or finished by hand.
    const unsettled = [
      ...read.values(),
      ...photos.filter((photo) => typeof photo !== "string"),
    ].filter(
      (photo) =>
        !photo.ai &&
        !hasCutout(photo) &&
        photo.state !== "uploading" &&
        (photo.state !== "ready" || isReplaced(photo)),
    );
    for (const [actionId, group] of byAction(
      unsettled,
      await findErrors(unsettled),
    )) {
      const action = await getAction(actionId);
      if (
        !action ||
        action.state === "resolved" ||
        action.counts.data_error + action.counts.transient_error === 0
      )
        continue;
      await addToAction(actor, actionId, group);
    }
  } catch (error) {
    logError("drafts.settleCutout", error);
  }
}
