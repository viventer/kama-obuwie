import "server-only";

import { toGrosze } from "@/lib/money";
import { AppError } from "@/server/errors";
import { adminDB } from "@/server/firebase";
import { RefundSchema, type StoredOrder, type StoreRefund } from "../schemas";
import { getReservedRefund, withStoreRefund } from "../store-refund";

/**
 * Records the refund of one store return in its order and counts the total again. Refuses with CONFLICT when the refunds
 * of the order would exceed the payment, so call it with PENDING before the money is sent: it is the reservation that
 * two returns of one order cannot pass at the same time. Safe to repeat.
 *
 * No access check: the P24 notification has no session. Panel operations authorize before they call it. Never export it
 * from a "use server" file.
 */
export async function saveStoreRefund(
  orderId: string,
  returnId: string,
  storeRefund: StoreRefund,
): Promise<void> {
  const ref = adminDB.collection("orders").doc(orderId);
  await adminDB.runTransaction(async (transaction) => {
    const order = (await transaction.get(ref)).data() as
      | StoredOrder
      | undefined;
    if (!order) throw new AppError("NOT_FOUND", "Zamówienie nie istnieje.");
    const paid = toGrosze(order.summary.totalToPay.amount);
    if (
      storeRefund.status !== "REFUSED" &&
      getReservedRefund(order.refund, returnId) + storeRefund.amount > paid
    ) {
      throw new AppError(
        "CONFLICT",
        "Suma zwrotów nie może być większa niż wpłata za zamówienie.",
      );
    }
    transaction.update(ref, {
      refund: RefundSchema.parse(withStoreRefund(order, returnId, storeRefund)),
    });
  });
}

/** Keeps the delivery date from InPost tracking. No access check: the store guest submits the return. */
export async function saveDeliveryDate(
  orderId: string,
  deliveredAt: string,
): Promise<void> {
  await adminDB.collection("orders").doc(orderId).update({ deliveredAt });
}
