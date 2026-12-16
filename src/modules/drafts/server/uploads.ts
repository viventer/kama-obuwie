import "server-only";

import { type Actor, authorize } from "@/server/auth/permissions";
import type {
  ConfirmReplacement,
  StartReplacement,
  StartUploads,
} from "../action-schemas";
import type { DraftPhotoView, PhotoUpload, UploadTarget } from "../types";
import { notImplemented } from "./notImplemented";

/*
 * Files go from the browser straight to Storage: start (documents and signed addresses), PUT, confirm. Every function
 * needs the lock of the import or the draft. Addresses live 15 minutes; a repeated start gives new ones.
 */

/**
 * Makes "uploading" photos, in the order given. Repeatable: a photo with the same id keeps its document, and one that
 * was confirmed needs no file. For an AI photo `file` is its version, else the raw file.
 */
export async function startUploads(
  actor: Actor,
  _input: StartUploads,
): Promise<PhotoUpload[]> {
  authorize(actor, "panel.access");
  return notImplemented("startUploads");
}

/**
 * Checks that the files exist, then calls `requestCutout`. An AI photo goes to `createAiPhoto` and never to the cutout
 * (K37). Photos without a file stay "uploading" and come back in `missing`.
 */
export async function confirmUploads(
  actor: Actor,
  _input: { photoIds: string[] },
): Promise<{ photos: DraftPhotoView[]; missing: string[] }> {
  authorize(actor, "panel.access");
  return notImplemented("confirmUploads");
}

/**
 * "Podmień plikiem". Refuses an AI photo (F5 §9). Null when the photo has this version already: no address, so its file
 * cannot be overwritten, and a window whose confirmation got lost goes straight to the confirmation.
 */
export async function startReplacement(
  actor: Actor,
  _input: StartReplacement,
): Promise<UploadTarget | null> {
  authorize(actor, "panel.access");
  return notImplemented("startReplacement");
}

/** Checks the file and adds it with `addPhotoVersion` as "replaced". Repeatable. */
export async function confirmReplacement(
  actor: Actor,
  _input: ConfirmReplacement,
): Promise<DraftPhotoView> {
  authorize(actor, "panel.access");
  return notImplemented("confirmReplacement");
}
