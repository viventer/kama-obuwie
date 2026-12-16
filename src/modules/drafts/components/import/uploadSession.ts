import {
  type UploadState,
  uploadPhotos,
} from "@/modules/drafts/client/uploads";
import type { ImportCard } from "@/modules/drafts/schemas";

/**
 * The uploads of an import live outside of its screen: leaving for the list and coming back keeps the files, so they are
 * still on their way or can be sent again. A reload of the page loses them.
 */

export type Shot = { id: string; file: File; takenAt: string };

export type SessionPhoto = Shot & {
  /** Null until the server has made the document of the photo. */
  state: UploadState | null;
  /** The photo has a document, so a saved import can name it. */
  isRegistered: boolean;
};

export type SessionPhotos = ReadonlyMap<string, SessionPhoto>;

export const NO_PHOTOS: SessionPhotos = new Map();

const photos = new Map<string, SessionPhotos>();
const handedOver = new Map<string, File[]>();
const unsaved = new Map<string, { revision: number; cards: ImportCard[] }>();
const listeners = new Set<() => void>();

export function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export const sessionPhotos = (importId: string): SessionPhotos =>
  photos.get(importId) ?? NO_PHOTOS;

export const isUploading = (importId: string): boolean =>
  [...sessionPhotos(importId).values()].some(
    ({ state }) => state?.kind !== "done" && state?.kind !== "failed",
  );

function set(importId: string, changed: SessionPhoto[]): void {
  const next = new Map(sessionPhotos(importId));
  for (const photo of changed) next.set(photo.id, photo);
  photos.set(importId, next);
  for (const listener of listeners) listener();
}

/** Uploads new photos, or sends failed ones again. */
export function sendPhotos(importId: string, shots: Shot[]): void {
  set(
    importId,
    shots.map((shot) => ({
      ...shot,
      state: null,
      isRegistered: sessionPhotos(importId).get(shot.id)?.isRegistered ?? false,
    })),
  );
  void uploadPhotos({
    owner: { kind: "import", importId },
    files: shots.map(({ id, file }) => ({ id, file })),
    onChange: (id, state) => {
      const photo = sessionPhotos(importId).get(id);
      // The screen does not show the progress of one file, only that it is on its way.
      if (!photo || photo.state?.kind === state.kind) return;
      set(importId, [
        {
          ...photo,
          state,
          isRegistered: photo.isRegistered || state.kind !== "failed",
        },
      ]);
    },
  });
}

/** Files chosen before the screen of the import was open, see `useStartImport`. */
export const handOver = (importId: string, files: File[]): void => {
  handedOver.set(importId, [...(handedOver.get(importId) ?? []), ...files]);
};

export function takeHandedOver(importId: string): File[] {
  const files = handedOver.get(importId) ?? [];
  handedOver.delete(importId);
  return files;
}

/**
 * The cards of a window that the server does not have in full, because some photos have no document yet. Null when it
 * has everything.
 */
export const keepUnsaved = (
  importId: string,
  value: { revision: number; cards: ImportCard[] } | null,
): void => {
  if (value) unsaved.set(importId, value);
  else unsaved.delete(importId);
};

export const unsavedOf = (importId: string) => unsaved.get(importId);

/** The import is gone. */
export const dropSession = (importId: string): void => {
  photos.delete(importId);
  handedOver.delete(importId);
  unsaved.delete(importId);
};
