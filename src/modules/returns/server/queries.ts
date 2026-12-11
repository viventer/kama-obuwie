import "server-only";

import { allegroRequest } from "@/integrations/allegro/client";
import type { StoredOrder } from "@/modules/orders/schemas";
import { type Actor, authorize } from "@/server/auth/permissions";
import { getDocumentsFromAdminDB } from "@/server/firestore";
import { getRefundMethod } from "../refund-method";
import type { AllegroReturn, ReturnWithOrder } from "../schemas";

const DAYS_30_MS = 30 * 24 * 60 * 60 * 1000;
/** The most values Firestore takes in one `in` filter. */
const IN_LIMIT = 30;

/** Returns from the last 30 days, newest first, of all orders or of one. */
export async function getAllegroReturns(
  actor: Actor,
  allegroOrderId?: string,
): Promise<AllegroReturn[]> {
  authorize(actor, "panel.access");

  const { customerReturns } = await allegroRequest<{
    customerReturns: AllegroReturn[];
  }>({
    path: "/order/customer-returns",
    query: {
      "createdAt.gte": new Date(Date.now() - DAYS_30_MS).toISOString(),
      limit: 500,
      orderId: allegroOrderId,
    },
    headers: {
      "Content-Type": "application/vnd.allegro.beta.v1+json",
      Accept: "application/vnd.allegro.beta.v1+json",
    },
    errorMessage: "Błąd podczas pobierania zwrotów z Allegro",
  });
  return customerReturns.sort(
    (a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt),
  );
}

/** Adds what the returns list shows from our orders. */
export async function addOrdersToReturns(
  actor: Actor,
  returns: AllegroReturn[],
): Promise<ReturnWithOrder[]> {
  authorize(actor, "panel.access");

  const ids = [...new Set(returns.map(({ orderId }) => orderId))];
  const chunks = Array.from(
    { length: Math.ceil(ids.length / IN_LIMIT) },
    (_, index) => ids.slice(index * IN_LIMIT, (index + 1) * IN_LIMIT),
  );
  const found = await Promise.all(
    chunks.map((chunk) =>
      getDocumentsFromAdminDB<StoredOrder>("orders", (ref) =>
        ref.where("allegroId", "in", chunk),
      ),
    ),
  );
  const orders = new Map(
    found
      .flatMap((list) => list ?? [])
      .map((order) => [
        order.allegroId,
        {
          id: order.id,
          refundMethod: getRefundMethod(order),
          offers: order.lineItems.map(({ offer }) => ({
            allegroId: offer.allegroId,
            thumbnail: offer.thumbnail,
            signature: offer.signature,
          })),
        },
      ]),
  );
  return returns.map((item) => ({
    ...item,
    order: orders.get(item.orderId) ?? null,
  }));
}
