import type { PhotoOwner } from "../action-schemas";
import type { AiPhoto } from "../schemas";
import type { DraftPhotoView } from "../types";

/**
 * Files from the browser to Storage: an address from `startUploads` or `startReplacement`, a PUT with exactly its
 * headers, the confirmation. The import and the card ("Dodaj zdjęcia", "Podmień plikiem", "Wgraj gotowe") use only
 * these two functions. They call the actions themselves, read the time of the shot and make the thumbnail.
 *
 * Neither rejects: a failure is a state of its file, and one failed file does not stop the others. To try again call
 * the function with the same ids; what is done already is not sent twice.
 */

export type UploadState =
  | { kind: "waiting" }
  /** `progress` from 0 to 1. */
  | { kind: "sending"; progress: number }
  | { kind: "confirming" }
  /** Give the photo to `updatePhotos` of the card, then save its place in `photoIds`. */
  | { kind: "done"; photo: DraftPhotoView }
  /** Also a file of a wrong type or too big, before anything is sent. In Polish. */
  | { kind: "failed"; message: string };

export type UploadResult = Extract<UploadState, { kind: "done" | "failed" }>;

export type NewPhotoFile = {
  /** Of the new photo, made by the caller: `crypto.randomUUID()`. */
  id: string;
  file: File;
  /** "Wgraj gotowe". */
  ai?: AiPhoto;
};

/** New photos of an import or a draft. The results are by photo id. `onChange` gets every state, also the last one. */
export async function uploadPhotos({
  files,
  onChange,
}: {
  owner: PhotoOwner;
  files: NewPhotoFile[];
  onChange(id: string, state: UploadState): void;
}): Promise<Record<string, UploadResult>> {
  for (const { id } of files) onChange(id, NOT_READY);
  return Object.fromEntries(files.map(({ id }) => [id, NOT_READY]));
}

/** "Podmień plikiem": a new version of one photo. `versionId` is made by the caller, as above. */
export async function replacePhoto({
  onChange,
}: {
  photoId: string;
  versionId: string;
  file: File;
  onChange(state: UploadState): void;
}): Promise<UploadResult> {
  onChange(NOT_READY);
  return NOT_READY;
}

/** Goes away when the import (I1) fills this file in. */
const NOT_READY: UploadResult = {
  kind: "failed",
  message: "Wgrywanie zdjęć jeszcze powstaje.",
};
