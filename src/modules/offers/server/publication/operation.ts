import "server-only";

import { z } from "zod";
import type { BackgroundOperation } from "@/server/background-actions/types";

const PublicationSettingsSchema = z.object({
  productId: z.string().min(1),
  /** The draft of the new listing process (K2). Decides where "Popraw" leads. */
  draftId: z.string().min(1).optional(),
});

/**
 * Publishes a model in the background: one item is the Allegro offer of one size (`{offerId}:{size}`) or the Merchant
 * Center entry of one color (`{offerId}:gmc`, all its sizes). Not registered until `perform` and `verify` work.
 *
 * - `perform` of a size: `createMissingSizeOffer` with `context.signal` and the lock owner `{actionId}:{item key}`.
 *   After the first created offer one write sets `offersIds` and `SKU` of all colors and `creationStage: "done"`.
 * - `perform` of `gmc`: `RetryableError` "Modelu nie ma jeszcze w sklepie" until that write.
 * - `verify` of a size: the saved id, then `findAllegroOfferByExternalId`. An offer found there still needs its id
 *   saved and its stock compared, also when our stock is 0 by now.
 * - Errors: see `createMissingSizeOffer`. `AllegroError` with 429 or 401 is a `RetryableError`, another 4xx is a
 *   `DataError` with a fix from `allegroErrors[].path`, status 0 and 5xx are thrown on unchanged.
 */
export const modelPublication: BackgroundOperation<
  typeof PublicationSettingsSchema
> = {
  type: "offers.publish",
  label: "Wystawianie",
  itemNoun: ["oferta", "oferty", "ofert"],
  settings: PublicationSettingsSchema,
  parallelism: 4,
  async perform() {
    throw new Error("modelPublication.perform is not implemented");
  },
  async verify() {
    throw new Error("modelPublication.verify is not implemented");
  },
};
