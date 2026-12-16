import type { DraftPhotoView } from "@/modules/drafts/types";

/** The place of F1b on a tile and in the window of a photo: the state of the cutout. Draws nothing until then. */
export default function PhotoProcessing(_props: {
  photo: DraftPhotoView;
  place: "tile" | "dialog";
  disabled: boolean;
}) {
  return null;
}
