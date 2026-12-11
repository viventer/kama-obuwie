import "server-only";

import { randomUUID } from "node:crypto";
import type { Refund, StoredOrder } from "@/modules/orders/schemas";
import { AppError } from "@/server/errors";
import { adminDB } from "@/server/firebase";
import { getRefundMethod, REFUND_REFUSALS } from "../refund-method";

/** Longer than the timeout of an Allegro request, so an attempt with an expired lock is no longer running. */
const LOCK_MS = 2 * 60 * 1000;

type StoredAttempt = {
  /** Allegro runs one command once, so a repeated attempt has to send the same id. */
  commandId: string;
  refund: Refund;
  startedAt: string;
  lockedUntil: number;
};
export type RefundAttempt = StoredAttempt & { repeated: boolean };

const attemptRef = (orderId: string) =>
  adminDB.collection("refundAttempts").doc(orderId);

/**
 * Reserves the refund of an order before any money moves. An attempt that is still stored has no known result: it can
 * only be repeated with the same lines, under its first `commandId`.
 */
export async function startRefundAttempt(
  orderId: string,
  refund: Refund,
): Promise<RefundAttempt> {
  return adminDB.runTransaction(async (transaction) => {
    const [order, previous] = await transaction.getAll(
      adminDB.collection("orders").doc(orderId),
      attemptRef(orderId),
    );
    if (getRefundMethod(order.data() as StoredOrder) === "REFUNDED") {
      throw new AppError("CONFLICT", REFUND_REFUSALS.REFUNDED);
    }

    const now = Date.now();
    const lockedUntil = now + LOCK_MS;
    const stored = previous.data() as StoredAttempt | undefined;
    if (!stored) {
      const attempt: StoredAttempt = {
        commandId: randomUUID(),
        refund,
        startedAt: new Date(now).toISOString(),
        lockedUntil,
      };
      transaction.set(attemptRef(orderId), attempt);
      return { ...attempt, repeated: false };
    }
    if (stored.lockedUntil > now) {
      throw new AppError(
        "CONFLICT",
        "Zwrot tej wpłaty jest właśnie zlecany. Odśwież stronę za chwilę.",
      );
    }
    if (linesKey(stored.refund) !== linesKey(refund)) {
      throw new AppError(
        "CONFLICT",
        `Nie wiadomo, czy poprzedni zwrot (${stored.refund.amount?.amount} zł) został wykonany. Powtórz go z tymi samymi ilościami i kwotami, pieniądze nie zostaną wysłane drugi raz.`,
      );
    }
    transaction.update(attemptRef(orderId), { lockedUntil });
    return { ...stored, lockedUntil, repeated: true };
  });
}

/** The result is known: the refund is saved on the order, or it was refused and no money moved. */
export async function closeRefundAttempt(orderId: string): Promise<void> {
  await attemptRef(orderId).delete();
}

/** The result is unknown: the attempt stays and can be repeated at once. */
export async function unlockRefundAttempt(orderId: string): Promise<void> {
  await attemptRef(orderId).update({ lockedUntil: 0 });
}

const linesKey = ({ lineItems = [] }: Refund): string =>
  lineItems
    .map(({ id, quantity, value }) => `${id}:${quantity}:${value?.amount}`)
    .join();
