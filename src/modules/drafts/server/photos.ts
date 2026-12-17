import "server-only";

import { FieldValue } from "firebase-admin/firestore";
import { type Actor, authorize } from "@/server/auth/permissions";
import { AppError } from "@/server/errors";
import { adminDB } from "@/server/firebase";
import type { CreateAiPhoto } from "../action-schemas";
import type { DraftPhoto, DraftPhotoWithId, PhotoVersion } from "../schemas";
import type { DraftPhotoView } from "../types";
import { requireLock } from "./lock";
import { requireNotPublished } from "./publicationRefusal";
import { withUrls } from "./storage";
import {
  draftOf,
  draftPhotos,
  drafts,
  newPhotoDocument,
  photoOf,
  readDraft,
  readImport,
  readPhotos,
} from "./store";

/**
 * The only write of a photo version: F1b, "Podmień plikiem" and F5. A transaction on the photo:
 *
 * - "no_photo": the document is gone. The caller deletes its file.
 * - "added": the version is in `versions` and `state` is "ready", without `failure`. It becomes the used one, except
 *   for a "cutout" while a "replaced" version is used, because a person chose that one.
 *
 * Sets `updatedAt`, as every write of a photo. Repeatable: a version with the same id is replaced, never added twice. No `actor` and no lock: F1b calls it from a
 * background item, so the callers in this module authorize. Never from an action.
 */
export async function addPhotoVersion(
  photoId: string,
  version: PhotoVersion,
): Promise<"added" | "no_photo"> {
  const ref = draftPhotos().doc(photoId);
  return adminDB.runTransaction(async (transaction) => {
    const doc = await transaction.get(ref);
    if (!doc.exists) return "no_photo";
    const { versions, versionId } = photoOf(doc);
    const used = versions.find(({ id }) => id === versionId);
    const keepsUsed = version.kind === "cutout" && used?.kind === "replaced";
    transaction.update(ref, {
      versions: [...versions.filter(({ id }) => id !== version.id), version],
      versionId: keepsUsed ? used.id : version.id,
      state: "ready",
      failure: FieldValue.delete(),
      updatedAt: new Date().toISOString(),
    });
    return "added";
  });
}

type PhotoPlace = Pick<DraftPhotoWithId, "id" | "draftId" | "importId">;

async function isInItsOwner({
  id,
  draftId,
  importId,
}: PhotoPlace): Promise<boolean> {
  // The import does not count any more once the photo belongs to a draft.
  const groups = draftId
    ? (await readDraft(draftId))?.colors
    : importId
      ? (await readImport(importId))?.cards.flatMap((card) => card.groups)
      : undefined;
  return groups?.some(({ photoIds }) => photoIds.includes(id)) ?? false;
}

/**
 * Whether the photo is in a color of its draft or in a group of its import. A removed photo keeps its document until
 * the draft or the import goes, so that removing can be undone. No `actor`, as above.
 */
export async function isPhotoInUse(photo: PhotoPlace): Promise<boolean> {
  if (await isInItsOwner(photo)) return true;
  // The caller may have read the photo before its import was approved or its color was put aside.
  const now = (await readPhotos([photo.id])).get(photo.id);
  return (
    now !== undefined &&
    now.draftId !== photo.draftId &&
    (await isInItsOwner(now))
  );
}

/**
 * Makes the document of an AI photo: "ready", with `ai`, one "ai" version and without `rawPath`. Its files have to be
 * in Storage already. Repeatable with the same id. Does not put the photo into a color: the card saves `photoIds`.
 * Refuses when the person does not hold the lock or the id belongs to another photo.
 */
export async function createAiPhoto(
  actor: Actor,
  { id, draftId, fileName, thumbPath, version, ai }: CreateAiPhoto,
): Promise<DraftPhotoView> {
  authorize(actor, "panel.access");
  await requireLock(actor, draftId);
  const ref = draftPhotos().doc(id);
  const photo = await adminDB.runTransaction(async (transaction) => {
    const [draftDoc, photoDoc] = await transaction.getAll(
      drafts().doc(draftId),
      ref,
    );
    if (!draftDoc.exists)
      throw new AppError("NOT_FOUND", "Tej wersji roboczej już nie ma.");
    const saved = photoDoc.exists ? photoOf(photoDoc) : null;
    const [other] =
      saved?.versions.filter(({ id: versionId }) => versionId !== version.id) ??
      [];
    // The upload of a ready file makes an "uploading" document first.
    if (saved && (saved.draftId !== draftId || !saved.ai || other))
      throw new AppError("INVALID", "To miejsce zajmuje już inne zdjęcie.");
    if (saved?.state === "ready") return saved;
    await requireNotPublished(draftOf(draftDoc));

    const now = new Date().toISOString();
    const created: DraftPhoto = {
      draftId,
      fileName,
      takenAt: saved?.takenAt ?? now,
      thumbPath,
      versions: [version],
      versionId: version.id,
      state: "ready",
      ai,
      updatedAt: now,
    };
    transaction.set(ref, newPhotoDocument(created));
    return { ...created, id };
  });
  return withUrls(photo);
}
