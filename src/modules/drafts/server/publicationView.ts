import "server-only";

import type { OfferWithId } from "@/modules/offers/schemas";
import { getOffer } from "@/modules/offers/server/queries";
import { modelPublication } from "@/modules/offers/server/service";
import type { Actor } from "@/server/auth/permissions";
import {
  getAction,
  getActionItems,
  getActiveItems,
} from "@/server/background-actions/service";
import type { ProductDraftWithId } from "../schemas";
import type { DraftPublicationView } from "../types";

const SYSTEM: Actor = { kind: "system", name: "qstash" };

const allegroIds = (offer: OfferWithId | null): Record<string, string> =>
  offer?.allegroOffersIds?.AL1 ?? {};

/** What the card and the list say about the publication. Null for a draft that was never published. */
export async function readPublication({
  publication,
}: ProductDraftWithId): Promise<DraftPublicationView | null> {
  if (!publication) return null;
  const actionId = await currentActionId(publication);
  const [action, items, offers] = await Promise.all([
    getAction(actionId),
    getActionItems(actionId),
    Promise.all(
      Object.entries(publication.offers).map(
        async ([colorId, { offerId }]) => ({
          colorId,
          offer: await getOffer(SYSTEM, offerId),
        }),
      ),
    ),
  ]);
  return {
    action: action?.state === "resolved" ? null : action,
    items,
    publishedOffers: offers.reduce(
      (sum, { offer }) => sum + Object.keys(allegroIds(offer)).length,
      0,
    ),
    missingOffers: offers.flatMap(({ colorId, offer }) =>
      Object.entries(offer?.availability ?? {})
        .filter(
          ([size, { value }]) => Number(value) > 0 && !allegroIds(offer)[size],
        )
        .map(([size]) => ({ colorId, size })),
    ),
  };
}

/**
 * The action of the last "Wystaw", or an earlier one that somebody has repeated in "Akcje w tle": it holds the sizes
 * then. An earlier one that only adds to Merchant Center makes no offer and does not count.
 */
async function currentActionId({
  actionId,
  offers,
}: NonNullable<ProductDraftWithId["publication"]>): Promise<string> {
  const ids = Object.values(offers).map(({ offerId }) => offerId);
  const holders = Object.entries(await getActiveItems(modelPublication.type))
    .filter(
      ([key]) =>
        !key.endsWith(":gmc") && ids.some((id) => key.startsWith(`${id}:`)),
    )
    .map(([, holder]) => holder);
  return holders.length === 0 || holders.includes(actionId)
    ? actionId
    : holders[0];
}
