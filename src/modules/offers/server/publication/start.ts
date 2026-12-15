import "server-only";

import type { SavedWithWarnings } from "@/modules/offers/action-schemas";
import type { Actor } from "@/server/auth/permissions";

/**
 * Starts the background action `offers.publish` for the offers saved by `prepareModelOffers`. It reads the product, the
 * offers and the sizing table fresh, and refuses with `AppError` when `findPublicationProblems` finds anything (K33),
 * so before the first Allegro offer.
 *
 * Items are only what is missing: `{offerId}:{size}` for a stock above 0 without a saved Allegro id, and
 * `{offerId}:gmc` for a color with Merchant Center on and not added yet. A size whose item in the earlier action ended
 * with an unknown outcome is missing too, also when its stock is 0 by now: its offer may be on sale on Allegro. Groups are the colors, the title is
 * "Wystawianie: Marka Kod". The same call is also "resume the publication".
 *
 * When nothing is missing it creates no action, because the engine refuses one without items. It makes sure the
 * product has `offersIds`, `SKU` and `creationStage: "done"` (the attempt that saved the last id may have ended before
 * that write), marks the earlier failed action as resolved and returns without an error. A model with no size in stock
 * does not get here: `findPublicationProblems` refuses it.
 *
 * `actionId` is made by the browser once per opened form, so a double click starts one action. An earlier failed action
 * of the same model is marked as resolved only after the new one exists.
 *
 * `warnings`: Polish sentences that do not stop it, e.g. a responsible producer replaced by the default one.
 */
export async function startModelPublication(
  _actor: Actor,
  _input: { actionId: string; productId: string; draftId?: string },
): Promise<SavedWithWarnings> {
  throw new Error("startModelPublication is not implemented");
}
