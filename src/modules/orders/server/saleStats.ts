import "server-only";

import { reconcileOrderSale } from "@/modules/stats/server/service";
import { logError } from "@/server/errors";

/** Settles the sales stats after a saved order or status. A failure is logged and does not undo the save. */
export async function syncOrderSaleStats(orderId: string): Promise<void> {
  await reconcileOrderSale(orderId).catch((error) =>
    logError("orders.saleStats", error, orderId),
  );
}
