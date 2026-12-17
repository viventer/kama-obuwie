import { useCallback, useState } from "react";
import { useToast } from "@/hooks/useToast";
import { type PhotoKind, placeAiPhoto } from "@/modules/drafts/photoProposal";
import type { DraftPhotoView } from "@/modules/drafts/types";
import { colorOf, type PhotoColors } from "../photos/order";
import { usePhotoChanges } from "../photos/usePhotoChanges";
import { UNDO_MS } from "../photos/usePlaceUploads";
import type { StageProps } from "../types";
import { acceptedKindOf, isAiAvailable } from "./aiPhotos";

/** The window of one kind of one color; `photoId` when it was opened from an accepted photo. */
export type AiWindowTarget = {
  colorId: string;
  kind: PhotoKind;
  photoId?: string;
};

export type AiPhotosStage = ReturnType<typeof useAiPhotos>;

/** What the AI photos of all colors share: the open window, the shoe text, the hint and the acceptance. */
export function useAiPhotos(
  props: StageProps<"photos">,
  /** What a move of photos does to the description. */
  noteAbout: (next: PhotoColors, from: number) => string,
  /** Opens the usual window of a photo: moving, the thumbnail, removing. */
  openDialog: (photoId: string) => void,
) {
  const { draft, photos, save, updatePhotos } = props;
  const { showToast } = useToast();
  const { change, undo } = usePhotoChanges(save);
  const [target, setTarget] = useState<AiWindowTarget>();
  const [shoe, setShoe] = useState<string>();
  const [pending, setPending] = useState<Record<string, number>>({});

  const reportPending = useCallback(
    (colorId: string, count: number) =>
      setPending((current) =>
        (current[colorId] ?? 0) === count
          ? current
          : { ...current, [colorId]: count },
      ),
    [],
  );
  const waiting = draft.colors.reduce(
    (sum, { id }) => sum + (pending[id] ?? 0),
    0,
  );

  /**
   * Puts an accepted photo in its color, the same way as a change of the order, with "Cofnij". `saved`: true when saved.
   * `isUndone`: "Cofnij" was clicked, so there is nothing to confirm.
   */
  const place = (
    colorId: string,
    kind: PhotoKind,
    photo: DraftPhotoView,
  ): { saved: Promise<boolean>; isUndone: () => boolean } => {
    let undone = false;
    updatePhotos([photo]);
    let before: PhotoColors = draft.colors;
    let after: PhotoColors = draft.colors;
    const saved = change((colors) => {
      before = colors;
      after = colors.map((color) =>
        color.id === colorId
          ? {
              ...color,
              photoIds: placeAiPhoto(color, photos, photo.id, kind),
            }
          : color,
      );
      return after;
    });
    const was = before.find(({ id }) => id === colorId)?.photoIds ?? [];
    const now = after.find(({ id }) => id === colorId)?.photoIds ?? [];
    const replaced = was.find((id) => !now.includes(id));
    const note =
      now.length > was.length ? noteAbout(after, now.indexOf(photo.id)) : "";
    showToast(
      `Zaakceptowano zdjęcie.${note}`,
      "default",
      UNDO_MS,
      undo((colors) => {
        undone = true;
        // The replaced photo goes back to its place, unless it was put somewhere else meanwhile.
        const restored =
          replaced !== undefined && !colorOf(colors, replaced)
            ? replaced
            : undefined;
        return colors.map((color) =>
          color.id === colorId
            ? {
                ...color,
                photoIds: color.photoIds.flatMap((id) =>
                  id !== photo.id ? [id] : restored ? [restored] : [],
                ),
              }
            : color,
        );
      }),
    );
    return { saved, isUndone: () => undone };
  };

  return {
    target,
    open: setTarget,
    close: () => setTarget(undefined),
    /** True when the photo is an accepted proposal and its window opened. */
    openPhoto(colorId: string, photoId: string): boolean {
      if (!isAiAvailable(props, colorId)) return false;
      const kind = acceptedKindOf(draft.id, colorId, photoId);
      if (!kind) return false;
      setTarget({ colorId, kind, photoId });
      return true;
    },
    /** From the window of F5 to the usual window of the accepted photo. */
    openDialog(photoId: string) {
      setTarget(undefined);
      openDialog(photoId);
    },
    shoe,
    setShoe,
    place,
    reportPending,
    /** Next to "Gotowe". */
    hint:
      waiting > 0
        ? `Niezaakceptowane zdjęcia AI (${waiting}) nie trafią do oferty.`
        : null,
  };
}
