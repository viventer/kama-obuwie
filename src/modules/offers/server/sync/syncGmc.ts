import "server-only";

import type { OfferWithId } from "@/modules/offers/schemas";
import { type Actor, authorize } from "@/server/auth/permissions";
import { logError } from "@/server/errors";
import { getDocumentsFromAdminDB } from "@/server/firestore";
import { syncGmcAvailability } from "../gmc/sync";

const BATCH_SIZE = 50;

/** Sends the stock of one batch of offers to Google. A failed offer is logged and does not stop the batch. */
export async function syncGmcBatch(actor: Actor, batch: number) {
  authorize(actor, "panel.access");

  const offers =
    (await getDocumentsFromAdminDB<OfferWithId>("offers", (ref) =>
      ref
        .where("isAddedToMerchantCenter", "==", true)
        .limit(BATCH_SIZE)
        .offset(batch * BATCH_SIZE),
    )) ?? [];
  const hasMore = offers.length === BATCH_SIZE;

  for (const offer of offers) {
    if (!offer.SKU) {
      console.warn(`[SYNC] offer ${offer.id} has no SKU, skipped`);
      continue;
    }
    try {
      await syncGmcAvailability(offer.SKU, offer.availability);
    } catch (error) {
      logError("offers.syncGmc", error, offer.id);
    }
  }

  return {
    success: true,
    batch,
    hasMore,
    processedOffers: offers.length,
    nextBatch: hasMore ? batch + 1 : null,
  };
}
