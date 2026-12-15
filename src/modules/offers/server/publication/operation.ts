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
 * - `verify` of a size: `findSizeOffer`, then `connectSizeOffer` without `sent`, also for a saved id and a stock of 0:
 *   the attempt may have ended between the id and the stock. Then "done", with its `warning`. `verify` does not know
 *   when that attempt was, and Allegro lists a new offer with a delay. So when nothing is found it waits about 30 s,
 *   stops waiting when `context.signal` aborts (then "unknown"), and searches once more. Only then "not_done".
 *   A failed search is "unknown".
 * - `verify` of `gmc`: "done" or "not_done" from our offer, never "unknown", because adding again only replaces the
 *   entry. An attempt cut off by the signal is still "unknown" for the engine, so `repeatRisk.serviceHref` and
 *   `confirm` get such items too: `confirm` refuses them with a `DataError`, the person repeats them.
 * - `repeatRisk` is required: a repeat after an unknown outcome can put a second offer on sale, so a person decides.
 * - `confirmManually` is required too: `confirm` reads the Allegro offer with this number, refuses one that is ended or
 *   has another `external.id` with a `DataError`, and connects it with `connectSizeOffer`.
 * - Errors: see `createMissingSizeOffer`. `AllegroError` with 429 or 401 is a `RetryableError`, another 4xx is a
 *   `DataError` with a fix from `allegroErrors[].path`, status 0 and 5xx are thrown on unchanged.
 */
type ModelPublication = BackgroundOperation<typeof PublicationSettingsSchema>;

export const modelPublication: ModelPublication &
  Required<Pick<ModelPublication, "repeatRisk" | "confirmManually">> = {
  type: "offers.publish",
  label: "Wystawianie",
  itemNoun: ["oferta", "oferty", "ofert"],
  settings: PublicationSettingsSchema,
  parallelism: 4,
  repeatRisk: {
    text: "Jeśli oferta już istnieje, na Allegro powstanie druga.",
    serviceLabel: "Sprawdź w Allegro",
    serviceIn: "w Allegro",
    serviceFrom: "z Allegro",
    serviceHref() {
      throw new Error("modelPublication.serviceHref is not implemented");
    },
  },
  confirmManually: {
    field: {
      label: "Numer oferty",
      format: "10–11 cyfr",
      pattern: "^\\d{10,11}$",
      hint: "Bez numeru nie połączymy oferty z naszym stanem i ceną.",
    },
    async confirm() {
      throw new Error("modelPublication.confirm is not implemented");
    },
  },
  async perform() {
    throw new Error("modelPublication.perform is not implemented");
  },
  async verify() {
    throw new Error("modelPublication.verify is not implemented");
  },
};
