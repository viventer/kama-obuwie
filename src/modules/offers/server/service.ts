import "server-only";

import type { SalesChannel } from "@/lib/constants";
import { type Actor, authorize } from "@/server/auth/permissions";
import type { Offer } from "../schemas";
import { type StockItem, syncOffersAvailabilityInternal } from "./availability";
import { patchOffer } from "./store";

// Operations of this module that other modules use.

export {
  createAllegroSizingTable,
  updateAllegroSizingTable,
} from "./allegro/sizingTables";
export { syncOffersAvailabilityInternal } from "./availability";

/** Saves the given fields of the offer. It does not tell Allegro or Google. */
export async function updateOffer(
  actor: Actor,
  offerId: string,
  patch: Partial<Offer>,
): Promise<void> {
  authorize(actor, "panel.access");
  await patchOffer(offerId, patch);
}

/**
 * Lowers the stock after an order or raises it after a return, here, on Google and on Allegro. `warnings` name the
 * items whose stock could not be changed somewhere.
 */
export async function changeAvailability(
  actor: Actor,
  {
    items,
    salesChannel,
    eventType,
  }: {
    items: StockItem[];
    salesChannel: SalesChannel;
    eventType: "order" | "return";
  },
): Promise<{ warnings: string[] }> {
  authorize(actor, "panel.access");
  return syncOffersAvailabilityInternal(items, salesChannel, eventType);
}
