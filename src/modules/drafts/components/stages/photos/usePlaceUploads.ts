import { useEffect, useRef } from "react";
import { useToast } from "@/hooks/useToast";
import type { StageUpdate } from "@/modules/drafts/hooks/useDraftCard";
import type { DraftPhotoView } from "@/modules/drafts/types";
import { addInBatchOrder, colorOf, placePhoto, removePhoto } from "./order";
import {
  countUnplaced,
  dropUpload,
  forgetUploads,
  isOnItsWay,
  type Upload,
  useUploads,
} from "./uploadStore";
import { usePhotoChanges } from "./usePhotoChanges";

export const UNDO_MS = 6000;

/**
 * Puts the files that arrived into their draft, whatever stage is open. While the card cannot be changed they wait.
 * Returns how many files are still on their way.
 */
export function usePlaceUploads({
  draftId,
  photos,
  isClosed,
  isFix,
  save,
  updatePhotos,
}: {
  draftId: string;
  photos: DraftPhotoView[];
  /** The photos cannot be changed now. */
  isClosed: boolean;
  /** A correction after a publication sends the stages that changed. */
  isFix: boolean;
  save: (update: StageUpdate<"photos">) => Promise<boolean>;
  updatePhotos(photos: DraftPhotoView[]): void;
}): number {
  const uploads = useUploads(draftId);
  const { showToast } = useToast();
  const { change, undo } = usePhotoChanges(save);
  const placing = useRef(new Set<string>());

  const place = async (upload: Upload) => {
    const { id, photoId, colorId, batch, ai, replaces, state } = upload;
    if (state.kind !== "done" || placing.current.has(id)) return;
    placing.current.add(id);
    updatePhotos([state.photo]);
    let replaced: Array<{ photoId: string; index: number }> = [];
    let isSaved = true;
    if (replaces) {
      if (isFix) isSaved = await save((current) => current);
    } else {
      isSaved = await change((colors) => {
        if (colorOf(colors, photoId)) return colors;
        if (!ai) return addInBatchOrder(colors, photoId, colorId, batch);
        // A ready AI photo takes the place of the earlier one of its kind.
        const before =
          colors.find((color) => color.id === colorId)?.photoIds ?? [];
        replaced = before.flatMap((other, index) =>
          photos.find((photo) => photo.id === other)?.ai?.kind === ai.kind
            ? [{ photoId: other, index }]
            : [],
        );
        const without = replaced.reduce(
          (next, other) => removePhoto(next, other.photoId),
          colors,
        );
        return placePhoto(
          without,
          photoId,
          colorId,
          ai.kind === "thumb" ? 0 : before.length,
        );
      });
    }
    placing.current.delete(id);
    if (isSaved) dropUpload(draftId, id);
    if (replaced.length > 0)
      showToast(
        "Zastąpiono poprzednie zdjęcie AI.",
        "default",
        UNDO_MS,
        undo((colors) =>
          replaced.reduce(
            (next, other) =>
              placePhoto(next, other.photoId, colorId, other.index),
            removePhoto(colors, photoId),
          ),
        ),
      );
  };

  const newest = useRef({ place, showToast, isFix });
  newest.current = { place, showToast, isFix };
  useEffect(() => {
    if (isClosed) return;
    for (const upload of uploads) void newest.current.place(upload);
  }, [uploads, isClosed]);

  const isOpen = useRef(false);
  useEffect(() => {
    isOpen.current = true;
    return () => {
      isOpen.current = false;
      setTimeout(() => {
        // Opened again at once, e.g. by the strict mode of React.
        if (isOpen.current) return;
        // Without its card a correction is lost, and so are its files.
        if (newest.current.isFix) return forgetUploads(draftId);
        const count = countUnplaced(draftId);
        if (count > 0)
          newest.current.showToast(
            `Zdjęcia jeszcze się wgrywają (${count}). Wróć do tego modelu, zanim odświeżysz albo zamkniesz stronę, bo inaczej do niego nie trafią.`,
            "default",
            12_000,
          );
      });
    };
  }, [draftId]);

  return uploads.filter(isOnItsWay).length;
}
