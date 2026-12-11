import "server-only";

import { type Actor, authorize } from "@/server/auth/permissions";
import { AppError } from "@/server/errors";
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
  return found.flatMap((orders) => orders ?? []);
}

/** The newest orders with this status. */
export async function getOrdersByStatus(
  actor: Actor,
  status: FulfillmentStatus,
  limit = 60,
): Promise<StoredOrder[]> {
  authorize(actor, "panel.access");
  const orders = await getDocumentsFromAdminDB<StoredOrder>("orders", (ref) =>
    ref
      .where("fulfillment.status", "==", status)
      .orderBy("createdAt", "desc")
      .limit(limit),
  );
  return orders ?? [];
}
