import "server-only";

import { type Actor, authorize } from "@/server/auth/permissions";
import { getDocumentsFromAdminDB } from "@/server/firestore";
import { readDocument } from "@/server/read-document";
import {
  type FulfillmentStatus,
  OrderSchema,
  type StoredOrder,
} from "../schemas";

/** Null when the order does not exist. */
export async function getOrder(
  actor: Actor,
  id: string,
): Promise<StoredOrder | null> {
  authorize(actor, "panel.access");
  return readDocument<StoredOrder>("orders", id, OrderSchema);
}

/** The order with this Allegro order id (`allegroId`), or null. */
export async function getOrderByAllegroId(
  actor: Actor,
  allegroId: string,
): Promise<StoredOrder | null> {
  authorize(actor, "panel.access");
  const orders = await getDocumentsFromAdminDB<StoredOrder>("orders", (ref) =>
    ref.where("allegroId", "==", allegroId).limit(1),
  );
  return orders?.[0] ?? null;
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
