import "server-only";

import type { SalesChannel } from "@/lib/constants";
import { type Actor, authorize } from "@/server/auth/permissions";
import { returnStock, type StockItem } from "./availability";

// Operations of this module that other modules use.

export {
  type LinkedColour,
  type LinkedOffers,
  linkAllegroOffers,
  type Slot,
} from "./allegroLinks";
export { publishSoldStock, takeStock } from "./availability";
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

/** Raises the stock after a return. `warnings` name the items whose stock could not be changed somewhere. */
export async function changeAvailability(
  actor: Actor,
  { items, salesChannel }: { items: StockItem[]; salesChannel: SalesChannel },
): Promise<{ warnings: string[] }> {
  authorize(actor, "panel.access");
  return returnStock(items, salesChannel);
}
