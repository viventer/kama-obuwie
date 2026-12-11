import "server-only";

import type { SalesChannel } from "@/lib/constants";
import { type Actor, authorize } from "@/server/auth/permissions";
import { type StockItem, syncOffersAvailabilityInternal } from "./availability";

// Operations of this module that other modules use.

export {
  createAllegroSizingTable,
  updateAllegroSizingTable,
} from "./allegro/sizingTables";
export { syncOffersAvailabilityInternal } from "./availability";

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
