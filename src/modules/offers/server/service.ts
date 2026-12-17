import "server-only";

import type { SalesChannel } from "@/lib/constants";
import { type Actor, authorize } from "@/server/auth/permissions";
import { type StockItem, syncOffersAvailabilityInternal } from "./availability";

// Operations of this module that other modules use.

export {
  type LinkedColour,
  type LinkedOffers,
  linkAllegroOffers,
  type Slot,
} from "./allegroLinks";
export { syncOffersAvailabilityInternal } from "./availability";
export { editOffer, setAvailability } from "./edit-offer";
export { addToMerchantCenter } from "./merchant-center";
export {
  saveProductDescription,
  saveProductParameters,
  saveProductPhotos,
} from "./product-content";
export { discardModelOffers } from "./publication/discard";
export { modelPublication } from "./publication/operation";
export { prepareModelOffers } from "./publication/prepare";
export { startModelPublication } from "./publication/start";
export { startAllegroSync } from "./sync/startSync";
export { syncGmcBatch } from "./sync/syncGmc";
export { syncAllegroOffers } from "./sync/syncOffers";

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
