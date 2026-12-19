import "server-only";

import { type Actor, authorize } from "@/server/auth/permissions";
import { AppError } from "@/server/errors";
import { adminDB } from "@/server/firebase";
import { getDocumentsFromAdminDB } from "@/server/firestore";
import { readDocument } from "@/server/read-document";
import {
  type FulfillmentStatus,
  OrderSchema,
  type StoredOrder,
} from "../schemas";

/** The most values Firestore takes in one `in` filter. */
const IN_LIMIT = 30;

/** Null when the order does not exist. */
export async function getOrder(
  actor: Actor,
  id: string,
): Promise<StoredOrder | null> {
  authorize(actor, "panel.access");
  return readDocument<StoredOrder>("orders", id, OrderSchema);
}

/** Like `getOrder`, but a missing order is refused. */
export async function requireOrder(
  actor: Actor,
  id: string,
): Promise<StoredOrder> {
  const order = await getOrder(actor, id);
  if (!order) throw new AppError("NOT_FOUND", "Zamówienie nie istnieje.");
  return order;
}

/** The orders the app has for these Allegro order ids, in any order. */
export async function getOrdersByAllegroIds(
  actor: Actor,
  allegroIds: string[],
): Promise<StoredOrder[]> {
  authorize(actor, "panel.access");
  const chunks = Array.from(
    { length: Math.ceil(allegroIds.length / IN_LIMIT) },
    (_, index) => allegroIds.slice(index * IN_LIMIT, (index + 1) * IN_LIMIT),
  );
  const found = await Promise.all(
    chunks.map((chunk) =>
      getDocumentsFromAdminDB<StoredOrder>("orders", (ref) =>
        ref.where("allegroId", "in", chunk),
      ),
    ),
  );
  return found.flat();
}

/** The newest orders with this status. */
export async function getOrdersByStatus(
  actor: Actor,
  status: FulfillmentStatus,
  limit = 60,
): Promise<StoredOrder[]> {
  authorize(actor, "panel.access");
  return getDocumentsFromAdminDB<StoredOrder>("orders", (ref) =>
    ref
      .where("fulfillment.status", "==", status)
      .orderBy("createdAt", "desc")
      .limit(limit),
  );
}

/** The orders with these ids, in any order. Missing ones are left out. */
export async function getOrdersByIds(
  actor: Actor,
  ids: string[],
): Promise<StoredOrder[]> {
  authorize(actor, "panel.access");
  return readOrdersByIds(ids);
}

/** No access check: the store return form reads the orders its session allows. Never export it from a "use server" file. */
export async function readOrdersByIds(ids: string[]): Promise<StoredOrder[]> {
  if (ids.length === 0) return [];
  const orders = adminDB.collection("orders");
  const snapshots = await adminDB.getAll(...ids.map((id) => orders.doc(id)));
  return snapshots.flatMap((snapshot) =>
    snapshot.exists
      ? [{ ...snapshot.data(), id: snapshot.id } as StoredOrder]
      : [],
  );
}

/**
 * Store orders of one customer, newest first. No access check, like `readOrdersByIds`: the caller must not show them to
 * anyone who only typed the e-mail (F8 spec §8). An order from before F8 is found only after the backfill script.
 */
export async function findStoreOrdersByEmail(
  email: string,
): Promise<StoredOrder[]> {
  const orders = await getDocumentsFromAdminDB<StoredOrder>("orders", (ref) =>
    ref.where("buyerEmailLower", "==", email.toLowerCase()),
  );
  return orders
    .filter(({ salesChannel }) => salesChannel === "DTC")
    .sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt));
}

/** The store order with this number, or null when the e-mail is not its buyer's. No access check, as above. */
export async function findStoreOrder(
  number: string,
  email: string,
): Promise<StoredOrder | null> {
  const orders = await getDocumentsFromAdminDB<StoredOrder>("orders", (ref) =>
    ref.where("number", "==", number),
  );
  return (
    orders.find(
      ({ salesChannel, buyer }) =>
        salesChannel === "DTC" &&
        buyer.email.toLowerCase() === email.toLowerCase(),
    ) ?? null
  );
}
