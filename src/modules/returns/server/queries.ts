import "server-only";

import { allegroRequest } from "@/integrations/allegro/client";
import { getPolandDateString } from "@/lib/datetime";
import { toGrosze } from "@/lib/money";
import {
  getOrdersByAllegroIds,
  getOrdersByIds,
  readOrdersByIds,
  requireOrder,
} from "@/modules/orders/server/queries";
import { getReservedRefund } from "@/modules/orders/store-refund";
import { type Actor, authorize } from "@/server/auth/permissions";
import { logError } from "@/server/errors";
import { adminDB } from "@/server/firebase";
import { getReturnUntil, getSentAt } from "../eligibility";
import { getRefundMethod } from "../refund-method";
import type {
  AllegroReturn,
  CustomerOrder,
  CustomerReturn,
  ReturnCard,
  ReturnRow,
  ReturnsList,
  ReturnWithOrder,
  StoredStoreReturn,
  StoreReturn,
} from "../schemas";
import { toCustomerOrder, toCustomerReturn } from "./customer-view";
import { getPricedLines } from "./order-lines";
import { readRefreshedAt } from "./refresh-state";
import { RETURNS, readReturnsOfOrders, requireReturn } from "./return-document";
import { toAllegroRow, toShopRow } from "./rows";
import { readSession } from "./session";

const DAY_MS = 24 * 60 * 60 * 1000;
const DAYS_30_MS = 30 * DAY_MS;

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
  const orders = new Map(
    (await getOrdersByAllegroIds(actor, ids)).map((order) => [
      order.allegroId,
      {
        id: order.id,
        buyerName:
          [order.buyer.firstName, order.buyer.lastName]
            .filter(Boolean)
            .join(" ") || order.buyer.companyName,
        refundMethod: getRefundMethod(order),
        offers: order.lineItems.map(({ offer }) => ({
          allegroId: offer.allegroId,
          size: offer.size,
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

/** The shop has a few returns a day, so this is over a year. Older ones stay in the database. */
const STORE_LIST_LIMIT = 500;

/** The panel table: store returns and Allegro returns of the last 30 days. A failure of Allegro hides only its own. */
export async function getReturnsList(actor: Actor): Promise<ReturnsList> {
  authorize(actor, "panel.access");

  const [shop, allegro, refreshedAt] = await Promise.all([
    getShopRows(actor),
    getAllegroReturns(actor)
      .then((returns) => addOrdersToReturns(actor, returns))
      .catch((error) => {
        logError("returns.list.allegro", error);
        return null;
      }),
    readRefreshedAt(),
  ]);
  return {
    rows: [...shop, ...(allegro ?? []).map(toAllegroRow)].sort(
      (a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt),
    ),
    allegroFailed: allegro === null,
    refreshedAt,
  };
}

async function getShopRows(actor: Actor): Promise<ReturnRow[]> {
  const { docs } = await adminDB
    .collection(RETURNS)
    .orderBy("createdAt", "desc")
    .limit(STORE_LIST_LIMIT)
    .get();
  const returns: StoredStoreReturn[] = docs.map((doc) => ({
    ...(doc.data() as StoreReturn),
    id: doc.id,
  }));
  const ids = [...new Set(returns.map(({ orderId }) => orderId))];
  const orders = new Map(
    (await getOrdersByIds(actor, ids)).map((order) => [order.id, order]),
  );
  const now = new Date();
  return returns.map((storeReturn) =>
    toShopRow(
      storeReturn,
      orders.get(storeReturn.orderId),
      returns.filter(({ orderId }) => orderId === storeReturn.orderId),
      now,
    ),
  );
}

/** The panel card of a store return. NOT_FOUND when the return or its order does not exist. */
export async function getReturnCard(
  actor: Actor,
  returnId: string,
): Promise<ReturnCard> {
  authorize(actor, "panel.access");

  const storeReturn = await requireReturn(returnId);
  const [order, returns] = await Promise.all([
    requireOrder(actor, storeReturn.orderId),
    readReturnsOfOrders([storeReturn.orderId]),
  ]);
  const until = getReturnUntil(order);
  const reported = getPolandDateString(new Date(storeReturn.createdAt));
  return {
    return: storeReturn,
    order: {
      id: order.id,
      payment: order.paymentType === "COD" ? "COD" : "P24",
      delivery: toGrosze(order.delivery?.cost?.amount ?? "0"),
      maxRefund: Math.max(
        0,
        toGrosze(order.summary.totalToPay.amount) -
          getReservedRefund(order.refund, returnId),
      ),
      deliveredAt: order.deliveredAt ?? null,
      sentAt: getSentAt(order),
    },
    daysLate: until
      ? Math.max(0, (Date.parse(reported) - Date.parse(until)) / DAY_MS)
      : 0,
    lines: getPricedLines(order, returns, returnId).map((line) => {
      const item = storeReturn.items.find(
        ({ lineItemId }) => lineItemId === line.lineItemId,
      );
      return {
        ...line,
        declared: item?.quantity ?? 0,
        reason: item?.reason ?? null,
      };
    }),
  };
}

// The customer's form. No actor: the guest session (`readSession`) decides which orders may be read.

/** Null without a session: the page goes back to the first step. Newest first. */
export async function getCustomerOrders(): Promise<CustomerOrder[] | null> {
  const session = await readSession();
  if (!session) return null;
  const [orders, returns] = await Promise.all([
    readOrdersByIds(session.orderIds),
    readReturnsOfOrders(session.orderIds),
  ]);
  const now = new Date();
  return orders
    .sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt))
    .map((order) =>
      toCustomerOrder(
        order,
        returns.filter(({ orderId }) => orderId === order.id),
        now,
      ),
    );
}

/** The screen with the code. Null without a session, or for a return of an order outside it. */
export async function getCustomerReturn(
  returnId: string,
): Promise<CustomerReturn | null> {
  const session = await readSession();
  if (!session) return null;
  const returns = await readReturnsOfOrders(session.orderIds);
  const storeReturn = returns.find(({ id }) => id === returnId);
  if (!storeReturn) return null;
  const [order] = await readOrdersByIds([storeReturn.orderId]);
  if (!order) return null;
  return toCustomerReturn(
    storeReturn,
    order,
    returns.filter(({ orderId }) => orderId === order.id),
    new Date(),
  );
}
