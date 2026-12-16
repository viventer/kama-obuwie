import "server-only";

import { type Actor, authorize } from "@/server/auth/permissions";
import type { CreateAiPhoto } from "../action-schemas";
import type { DraftPhotoWithId, PhotoVersion } from "../schemas";
import type { DraftPhotoView } from "../types";
import { notImplemented } from "./notImplemented";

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
  _photoId: string,
  _version: PhotoVersion,
): Promise<"added" | "no_photo"> {
  return notImplemented("addPhotoVersion");
}

/**
 * Whether the photo is in a color of its draft or in a group of its import. A removed photo keeps its document until
 * the draft or the import goes, so that removing can be undone. No `actor`, as above.
 */
export async function isPhotoInUse(
  _photo: Pick<DraftPhotoWithId, "id" | "draftId" | "importId">,
): Promise<boolean> {
  return notImplemented("isPhotoInUse");
}

/**
 * Makes the document of an AI photo: "ready", with `ai`, one "ai" version and without `rawPath`. Its files have to be
 * in Storage already. Repeatable with the same id. Does not put the photo into a color: the card saves `photoIds`.
 * Refuses when the person does not hold the lock or the id belongs to another photo.
 */
export async function createAiPhoto(
  actor: Actor,
  _input: CreateAiPhoto,
): Promise<DraftPhotoView> {
  authorize(actor, "panel.access");
  return notImplemented("createAiPhoto");
}
