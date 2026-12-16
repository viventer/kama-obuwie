import type { DraftPhotoWithId } from "./schemas";

/** The engine does not tell the feature that an item is gone, so a photo left in "processing" has this reason. */
/** The type of the background action that removes backgrounds. */
export const CUTOUT_ACTION_TYPE = "drafts.cutout";

/** An import has one action, so has a model for the photos added in its card. */
export const cutoutActionId = ({
  importId,
  draftId,
}: Pick<DraftPhotoWithId, "importId" | "draftId">) =>
  `cutout-${importId ?? draftId}`;

export const NO_ANSWER_FAILURE = "Brak odpowiedzi po 3 próbach.";

export type CutoutDisplayState =
  | { kind: "uploading" }
  | { kind: "processing" }
  | { kind: "ready" }
  | { kind: "failed"; reason: string };

/**
 * What the card shows for a photo (F1b spec §5). `activeItems`: photo id → action id of the items that wait, run or
 * retry, as `getActiveItems` of F9 gives them. An AI photo never goes to the cutout.
 */
export function cutoutDisplayState(
  photo: Pick<DraftPhotoWithId, "id" | "state" | "failure" | "ai">,
  activeItems: Readonly<Record<string, string>>,
): CutoutDisplayState {
  if (photo.state === "uploading") return { kind: "uploading" };
  if (photo.ai || photo.state === "ready") return { kind: "ready" };
  if (activeItems[photo.id]) return { kind: "processing" };
  return {
    kind: "failed",
    reason: (photo.state === "failed" && photo.failure) || NO_ANSWER_FAILURE,
  };
}
