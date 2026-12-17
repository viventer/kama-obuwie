import "server-only";

import type { RequestProposalResult } from "@/server/ai/types";
import { type Actor, authorize } from "@/server/auth/permissions";
import type {
  AcceptAiPhotoInput,
  GeneratePhotoInput,
  SuggestScenesInput,
} from "../photoProposal";
import type { DraftPhotoView } from "../types";

/*
 * F5 on the server (spec §3, §5; implementation.md §6). Contract of wave 0, bodies by S1.
 *
 * Every function: `authorize` → the lock of the person (`requireLock`) → the fresh draft and its color → refuses once the
 * model is published or being published (`requireNotPublished`). Paths of files come only from the saved draft.
 */

const notWritten = (): never => {
  throw new Error("F5 server is not written yet");
};

/**
 * "Generuj", "Generuj ponownie" and "Popraw" of one kind of one color. Only chosen photos of this color, ready and not
 * made by AI (K2). At `fix` the data and the task come from `output` of the corrected version, not from `request`
 * (K7), and a photo that is gone refuses: "Usunięto zdjęcie, z którego powstała ta wersja. Zaznacz zdjęcia i wygeneruj
 * od nowa." With `basePhotoId` the task is `F5.sameShot`, its format the one of the base (K6). Changes no draft (K8).
 */
export async function generatePhoto(
  actor: Actor,
  _input: GeneratePhotoInput,
): Promise<RequestProposalResult> {
  authorize(actor, "panel.access");
  return notWritten();
}

/** "Zaproponuj sceny": `F5.scenes` with the shoe and previews of the chosen photos, the key of the whole draft. */
export async function suggestScenes(
  actor: Actor,
  _input: SuggestScenesInput,
): Promise<RequestProposalResult> {
  authorize(actor, "panel.access");
  return notWritten();
}

/**
 * Makes the accepted photo: copies the image of version `n` to `drafts/` (no `makePublic`), adds the metadata of AI
 * when it lacks them and calls `createAiPhoto` with `aiPhotoId`. Repeatable (K10). Does not change `photoIds` and does
 * not mark the proposal. Refuses when the photo is already in another color. Returns the photo for `updatePhotos`.
 */
export async function acceptAiPhoto(
  actor: Actor,
  _input: AcceptAiPhotoInput,
): Promise<DraftPhotoView> {
  authorize(actor, "panel.access");
  return notWritten();
}

/** After the card saved `photoIds`: checks that the photo is in the color, then `markProposalAccepted` (`edited: false`). */
export async function confirmAiPhoto(
  actor: Actor,
  _input: AcceptAiPhotoInput,
): Promise<void> {
  authorize(actor, "panel.access");
  notWritten();
}
