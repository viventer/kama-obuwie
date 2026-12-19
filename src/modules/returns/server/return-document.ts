import "server-only";

import { saveStoreRefund } from "@/modules/orders/server/service";
import type { Actor } from "@/server/auth/permissions";
import { AppError } from "@/server/errors";
import { adminDB } from "@/server/firebase";
import { readDocument } from "@/server/read-document";
import {
  type HistoryActor,
  type StoredStoreReturn,
  type StoreReturn,
  StoreReturnSchema,
} from "../schemas";
import { canChangeStatus } from "../status";

export const RETURNS = "returns";

/** A store return, or NOT_FOUND. No access check: the caller has made it. */
export async function requireReturn(
  returnId: string,
): Promise<StoredStoreReturn> {
  const found = await readDocument<StoredStoreReturn>(
    RETURNS,
    returnId,
    StoreReturnSchema,
  );
  if (!found) throw new AppError("NOT_FOUND", "Nie ma takiego zwrotu.");
  return found;
}

/** All store returns of these orders, oldest first. No access check, as above. */
export async function readReturnsOfOrders(
  orderIds: string[],
): Promise<StoredStoreReturn[]> {
  const found = await Promise.all(
    orderIds.map((orderId) =>
      adminDB.collection(RETURNS).where("orderId", "==", orderId).get(),
    ),
  );
  return found
    .flatMap(({ docs }) => docs)
    .map((doc) => ({ ...(doc.data() as StoreReturn), id: doc.id }))
    .sort((a, b) => Date.parse(a.createdAt) - Date.parse(b.createdAt));
}

/** Who did it, for the history. The name is copied, so the card does not need the user document. */
export async function toHistoryActor(actor: Actor): Promise<HistoryActor> {
  if (actor.kind === "system") return { kind: "SYSTEM" };
  const user = await adminDB.collection("users").doc(actor.userId).get();
  const name: unknown = user.data()?.firstName || user.data()?.email;
  return {
    kind: "USER",
    userId: actor.userId,
    name: typeof name === "string" ? name : "Pracownik",
  };
}

export type ReturnChange = Omit<
  Partial<StoreReturn>,
  "history" | "statusChangedAt" | "createdAt" | "orderId"
>;

/**
 * The only way to change a store return: `change` gets the current one inside a transaction and returns the new fields,
 * or throws an AppError. A new status has to be allowed by `canChangeStatus`, so of two operations at once the second
 * gets CONFLICT. `undefined` deletes a field, and leaving NEEDS_CHECK needs `problem: null`. `history` adds one entry;
 * leave it out for a change nobody has to see. `change` can run twice: no calls to other services in it.
 *
 * A change with `refund` is saved in the order too, in the same transaction (`saveStoreRefund`), so the return and the
 * reservation in the order cannot differ. Pass `status` and `refund` together. It also refuses with CONFLICT what the
 * order does not allow, and then nothing is saved.
 */
export async function changeReturn(
  returnId: string,
  change: (current: StoredStoreReturn) => ReturnChange,
  history?: { by: HistoryActor; text: string },
): Promise<StoredStoreReturn> {
  const ref = adminDB.collection(RETURNS).doc(returnId);
  return adminDB.runTransaction(async (transaction) => {
    const data = (await transaction.get(ref)).data() as StoreReturn | undefined;
    if (!data) throw new AppError("NOT_FOUND", "Nie ma takiego zwrotu.");
    const current = { ...data, id: returnId };
    const fields = change(current);
    const now = new Date().toISOString();
    const next = { ...current, ...fields };
    // A new code keeps the status CREATED, and that is a change too.
    if ("status" in fields || "problem" in fields) {
      if (!canChangeStatus(current, next)) {
        throw new AppError(
          "CONFLICT",
          "Ten zwrot zmienił się w międzyczasie. Odśwież stronę.",
        );
      }
      next.statusChangedAt = now;
    }
    if (history) {
      next.history = [
        ...current.history,
        { at: now, status: next.status, ...history },
      ];
    }
    // Parsing drops nothing we know and refuses a wrong shape. JSON removes the undefined fields.
    const { id: _id, ...saved } = StoreReturnSchema.parse(next);
    // Firestore wants every read before the first write, and this one reads the order.
    if ("refund" in fields && saved.refund) {
      const { amount, delivery, lines, status } = saved.refund;
      await saveStoreRefund(transaction, current.orderId, returnId, {
        status,
        amount,
        delivery,
        lines: lines.map(({ lineItemId, quantity }) => ({
          id: lineItemId,
          quantity,
        })),
      });
    }
    transaction.set(ref, JSON.parse(JSON.stringify(saved)));
    return { ...saved, id: returnId };
  });
}
