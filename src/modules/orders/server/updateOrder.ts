import "server-only";

import type { Actor } from "@/server/auth/permissions";
import { adminDB } from "@/server/firebase";
import { type Order, OrderSchema, type StoredOrder } from "../schemas";
import { requireOrder } from "./queries";
import { syncOrderSaleStats } from "./saleStats";

/**
 * Writes the given fields, sets `statusChangedAt` when the status changes and settles the sales stats. Returns the
 * order after the write. It sends nothing to the customer or to Allegro.
 */
export async function updateOrder(
  actor: Actor,
  id: string,
  fields: Omit<Partial<Order>, "stats">,
): Promise<StoredOrder> {
  const before = await requireOrder(actor, id);

  // Firestore refuses a write with an undefined value, and forms leave empty optional fields undefined.
  const patch: Partial<Order> = JSON.parse(JSON.stringify(fields));
  const status = patch.fulfillment?.status;
  if (status && status !== before.fulfillment?.status) {
    patch.statusChangedAt = new Date().toISOString();
  }

  OrderSchema.partial().parse(patch);
  if (Object.keys(patch).length > 0) {
    await adminDB.collection("orders").doc(id).update(patch);
  }
  await syncOrderSaleStats(id);
  return { ...before, ...patch };
}
