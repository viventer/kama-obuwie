/**
 * Files on their way to Storage, by draft. They live outside of the stage, so a switch to another stage loses none, and
 * a file that arrived while nobody could place it waits for the next visit.
 */
import { useSyncExternalStore } from "react";
import {
  cancelUploads,
  replacePhoto,
  type UploadState,
  uploadPhotos,
} from "@/modules/drafts/client/uploads";
import type { AiPhoto } from "@/modules/drafts/schemas";

export type Upload = {
  /** The id of the new photo, or of the new version of a replaced one. */
  id: string;
  photoId: string;
  replaces: boolean;
  colorId: string;
  file: File;
  ai?: Pick<AiPhoto, "kind">;
  /** The new photos chosen together, in the order of choosing. */
  batch: string[];
  state: UploadState;
};

const NONE: Upload[] = [];
const uploads = new Map<string, Upload[]>();
/** Puts an arrived file into its draft. Given by the stage, see `PhotosStage`. */
const placers = new Map<string, (upload: Upload) => void>();
const listeners = new Set<() => void>();

function set(draftId: string, change: (list: Upload[]) => Upload[]) {
  uploads.set(draftId, change(uploads.get(draftId) ?? NONE));
  for (const listener of listeners) listener();
}

const subscribe = (listener: () => void) => {
  listeners.add(listener);
  return () => listeners.delete(listener);
};

export const useUploads = (draftId: string): Upload[] =>
  useSyncExternalStore(
    subscribe,
    () => uploads.get(draftId) ?? NONE,
    () => NONE,
  );

export const setPlacer = (draftId: string, place: (upload: Upload) => void) =>
  placers.set(draftId, place);

/** Before the draft is deleted: no new file of it may be on its way. */
export function cancelDraftUploads(draftId: string): void {
  // Not a replacement: a cancelled id stays cancelled, and its photo stays when the draft is not deleted after all.
  const dropped = (uploads.get(draftId) ?? NONE).filter(
    ({ replaces, state }) => !replaces && state.kind !== "done",
  );
  cancelUploads(dropped.map(({ photoId }) => photoId));
  set(draftId, (list) => list.filter((upload) => !dropped.includes(upload)));
}

export const dropUpload = (draftId: string, id: string) =>
  set(draftId, (list) => list.filter((upload) => upload.id !== id));

function receive(draftId: string, id: string, state: UploadState) {
  set(draftId, (list) =>
    list.map((upload) => (upload.id === id ? { ...upload, state } : upload)),
  );
  const upload = uploads.get(draftId)?.find((other) => other.id === id);
  if (upload && state.kind === "done") placers.get(draftId)?.(upload);
}

/** Also "Ponów": with the same ids, so nothing is sent twice. */
export function send(draftId: string, sent: Omit<Upload, "state">[]) {
  set(draftId, (list) => [
    ...list.filter(({ id }) => !sent.some((other) => other.id === id)),
    ...sent.map((upload) => ({
      ...upload,
      state: { kind: "waiting" as const },
    })),
  ]);
  for (const { id, photoId, file } of sent.filter((u) => u.replaces))
    void replacePhoto({
      photoId,
      versionId: id,
      file,
      onChange: (state) => receive(draftId, id, state),
    });
  const added = sent.filter((upload) => !upload.replaces);
  if (added.length > 0)
    void uploadPhotos({
      owner: { kind: "draft", draftId },
      files: added.map(({ id, file, ai }) => ({ id, file, ai })),
      onChange: (id, state) => receive(draftId, id, state),
    });
}
