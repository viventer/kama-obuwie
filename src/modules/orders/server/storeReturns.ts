import "server-only";

import type { Transaction } from "firebase-admin/firestore";
import { toGrosze } from "@/lib/money";
import { AppError } from "@/server/errors";
import { adminDB } from "@/server/firebase";
import { RefundSchema, type StoredOrder, type StoreRefund } from "../schemas";
import {
  getReservedPairs,
  getReservedRefund,
  withStoreRefund,
} from "../store-refund";

/**
 * Records the refund of one store return in its order and counts the total again. Only `changeReturn` in `returns` calls
 * it, in the transaction that changes the return, so the two documents cannot differ. It reads the order before it
 * writes: nothing may be written in the transaction earlier.
 *
 * A refund that starts (PENDING, or DONE for a bank transfer) is a reservation, and CONFLICT refuses it when the refunds
 * of the order would exceed the payment or the ordered pairs of a line. What is already reserved, and a DONE for a
 * refund that was sent before, is a fact and is always saved, also above the limit: the money has left.
 *
 * No access check: the P24 notification has no session. Panel operations authorize before they call it. Never export it
 * from a "use server" file.
 */
export async function saveStoreRefund(
  transaction: Transaction,
  orderId: string,
  returnId: string,
  storeRefund: StoreRefund,
): Promise<void> {
  const ref = adminDB.collection("orders").doc(orderId);
  const order = (await transaction.get(ref)).data() as StoredOrder | undefined;
  if (!order) throw new AppError("NOT_FOUND", "Zamówienie nie istnieje.");
  if (isNewReservation(order.refund?.storeRefunds?.[returnId], storeRefund)) {
    checkLimits(order, returnId, storeRefund);
  }
  transaction.update(ref, {
    refund: RefundSchema.parse(withStoreRefund(order, returnId, storeRefund)),
  });
}

function isNewReservation(
  previous: StoreRefund | undefined,
  { amount, status }: StoreRefund,
): boolean {
  if (status === "REFUSED") return false;
  if (!previous) return true;
  if (status === "DONE") return false;
  return previous.status === "REFUSED" || previous.amount !== amount;
}

function checkLimits(
  order: StoredOrder,
  returnId: string,
  { amount, lines }: StoreRefund,
): void {
  const paid = toGrosze(order.summary.totalToPay.amount);
  if (getReservedRefund(order.refund, returnId) + amount > paid) {
    throw new AppError(
      "CONFLICT",
      "Suma zwrotów nie może być większa niż wpłata za zamówienie.",
    );
  }
  const pairs = getReservedPairs(order.refund, returnId);
  const isTooMany = lines.some(({ id, quantity }) => {
    const ordered =
      order.lineItems.find((item) => item.id === id)?.quantity ?? 0;
    return (pairs.get(id) ?? 0) + quantity > ordered;
  });
  if (isTooMany) {
    throw new AppError(
      "CONFLICT",
      "Nie można zwrócić wpłaty za więcej par, niż było w zamówieniu.",
    );
  }
}

/** Keeps the delivery date from InPost tracking. No access check: a store guest opens the return form. */
export async function saveDeliveryDate(
  orderId: string,
  deliveredAt: string,
): Promise<void> {
  await adminDB.collection("orders").doc(orderId).update({ deliveredAt });
}
