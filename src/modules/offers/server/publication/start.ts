import "server-only";

import type { SavedWithWarnings } from "@/modules/offers/action-schemas";
import type { Actor } from "@/server/auth/permissions";

/**
 * Starts the background action `offers.publish` for the offers saved by `prepareModelOffers`. It reads the product, the
 * offers and the sizing table fresh, and refuses with `AppError` when `findPublicationProblems` finds anything (K33),
 * so before the first Allegro offer.
 *
 * Items are only what is missing: `{offerId}:{size}` for a stock above 0 without a saved Allegro id, and
 * `{offerId}:gmc` for a color with Merchant Center on and not added yet. Groups are the colors, the title is
 * "Wystawianie: Marka Kod". The same call is also "resume the publication".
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
