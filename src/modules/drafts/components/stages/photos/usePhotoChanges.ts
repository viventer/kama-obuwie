import { useToast } from "@/hooks/useToast";
import type { StageUpdate } from "@/modules/drafts/hooks/useDraftCard";
import type { PhotoColors } from "./order";

/** Changes of the photos of the colors, with an undo for a toast. */
export function usePhotoChanges(
  save: (update: StageUpdate<"photos">) => Promise<boolean>,
) {
  const { showToast } = useToast();
  const change = (next: (colors: PhotoColors) => PhotoColors) =>
    save((current) => ({ colors: next(current.colors) }));
  return {
    change,
    /** An undo can come after the card was closed, so say when nothing was saved. */
    undo: (next: (colors: PhotoColors) => PhotoColors) => ({
      label: "Cofnij",
      onClick: () =>
        void change(next).then((isSaved) => {
          if (!isSaved)
            showToast(
              "Nie zapisano cofnięcia. Otwórz model i sprawdź zdjęcia.",
              "error",
            );
        }),
    }),
  };
}
