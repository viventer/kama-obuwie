import "server-only";

import { AppError } from "@/server/errors";
import { adminDB } from "@/server/firebase";
import { type Order, OrderSchema } from "../schemas";
import { syncOrderSaleStats } from "./createOrder";

/**
 * Writes the given fields and settles the sales stats. It sends nothing to the customer or to Allegro.
 * No access check: the caller authorizes.
 */
export async function updateOrder(
  id: string,
  fields: Omit<Partial<Order>, "stats">,
): Promise<void> {
  const orderRef = adminDB.collection("orders").doc(id);
  const snapshot = await orderRef.get();
  if (!snapshot.exists) {
    throw new AppError("NOT_FOUND", "Zamówienie nie istnieje.");
  }

  // Firestore refuses a write with an undefined value, and forms leave empty optional fields undefined.
  const patch: Partial<Order> = JSON.parse(JSON.stringify(fields));
  const before = snapshot.data() as Order;
  const status = patch.fulfillment?.status;
  if (status && status !== before.fulfillment?.status) {
    patch.statusChangedAt = new Date().toISOString();
  }

  OrderSchema.partial().parse(patch);
  if (Object.keys(patch).length > 0) {
    await orderRef.update(patch);
  }
  await syncOrderSaleStats(id);
}
