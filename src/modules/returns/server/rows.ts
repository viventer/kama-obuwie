import "server-only";

import { toGrosze } from "@/lib/money";
import { extractSizeFromTitle } from "@/modules/catalog/titles";
import type { StoredOrder } from "@/modules/orders/schemas";
import { reasonTranslations } from "../constants";
import { suggestRefund } from "../refund-amount";
import { getResultSteps } from "../result-steps";
import {
  type AllegroReturn,
  type ReturnRow,
  type ReturnRowProblem,
  type ReturnWithOrder,
  type StoredStoreReturn,
} from "../schemas";
import type { StoreReturnStatus } from "../status";
import { getPricedLines } from "./order-lines";

const PROBLEM_DETAILS: Record<ReturnRowProblem, string> = {
  NO_CODE: "InPost nie wydał kodu",
  REFUND_UNKNOWN: "P24 nie odpowiada",
  REFUND_REFUSED: "wpłata niezwrócona",
  STOCK: "stan nie wrócił",
  STOCK_CHECK: "sprawdź stan ręcznie",
  DOCUMENT: "brak dokumentu",
  EMAIL: "e-mail nie wysłany",
};

/** `returns` are all store returns of the order. `order` is undefined only when somebody deleted it. */
export function toShopRow(
  storeReturn: StoredStoreReturn,
  order: StoredOrder | undefined,
  returns: StoredStoreReturn[],
  now: Date,
): ReturnRow {
  const { customer, items, refund, inpost } = storeReturn;
  const problem = getRowProblem(storeReturn, now);
  return {
    source: "SHOP",
    id: storeReturn.id,
    number: storeReturn.orderNumber,
    customer: { ...customer, login: null },
    items: items.map(({ lineItemId, quantity, reason }) => {
      const offer = order?.lineItems.find(({ id }) => id === lineItemId)?.offer;
      return {
        name: offer?.name ?? offer?.signature ?? "Produkt",
        size: offer?.size ?? null,
        thumbnail: offer?.thumbnail ?? null,
        quantity,
        reason: reasonTranslations[reason],
      };
    }),
    amount:
      refund?.amount ??
      (order
        ? suggestRefund(
            getPricedLines(order, returns, storeReturn.id),
            items,
            toGrosze(order.delivery?.cost?.amount ?? "0"),
          ).total
        : 0),
    payment: order?.paymentType === "COD" ? "COD" : "P24",
    status: storeReturn.status,
    problem,
    detail: problem
      ? PROBLEM_DETAILS[problem]
      : storeReturn.status === "HELD"
        ? "czeka na klienta"
        : null,
    codes: inpost.map(({ code }) => code),
    createdAt: storeReturn.createdAt,
    ...getParcelMoves(storeReturn),
    statusChangedAt: storeReturn.statusChangedAt,
  };
}

/** The first parcel that moved: after a new code the customer may still use the old one. */
export function getParcelMoves({ inpost }: Pick<StoredStoreReturn, "inpost">): {
  sentAt: string | null;
  deliveredAt: string | null;
} {
  const first = (dates: (string | undefined)[]) =>
    dates.filter((date) => date !== undefined).sort()[0] ?? null;
  return {
    sentAt: first(inpost.map(({ sentAt }) => sentAt)),
    deliveredAt: first(inpost.map(({ deliveredAt }) => deliveredAt)),
  };
}

function getRowProblem(
  storeReturn: StoredStoreReturn,
  now: Date,
): ReturnRowProblem | null {
  if (storeReturn.problem) return storeReturn.problem;
  const steps = getResultSteps(storeReturn, now);
  if (steps?.stock === "FAILED") return "STOCK";
  if (steps?.stock === "CHECK") return "STOCK_CHECK";
  if (steps?.document === "FAILED") return "DOCUMENT";
  if (steps?.email === "FAILED") return "EMAIL";
  return null;
}

// F8 P1: Allegro returns in the same table.

const ALLEGRO_STATUS: Record<AllegroReturn["status"], StoreReturnStatus> = {
  CREATED: "CREATED",
  DISPATCHED: "SENT",
  IN_TRANSIT: "SENT",
  DELIVERED: "DELIVERED",
  WAREHOUSE_DELIVERED: "DELIVERED",
  WAREHOUSE_VERIFICATION: "DELIVERED",
  FINISHED: "DONE",
  FINISHED_APT: "DONE",
  COMMISSION_REFUND_CLAIMED: "DONE",
  COMMISSION_REFUNDED: "DONE",
  REJECTED: "REJECTED",
};

const ALLEGRO_DETAILS: Partial<Record<AllegroReturn["status"], string>> = {
  IN_TRANSIT: "w transporcie",
  COMMISSION_REFUNDED: "prowizja zwrócona",
};

export function toAllegroRow(allegroReturn: ReturnWithOrder): ReturnRow {
  const { id, buyer, items, order, parcels, status } = allegroReturn;
  const sentAt = parcels?.at(-1)?.createdAt ?? null;
  return {
    source: "ALLEGRO",
    allegroReturn,
    id,
    number: allegroReturn.referenceNumber,
    customer: {
      name: order?.buyerName ?? null,
      email: buyer.email,
      login: buyer.login,
      phoneNumber: null,
    },
    items: items.map(({ offerId, name, quantity, reason }) => {
      const offer = order?.offers.find(
        ({ allegroId }) => allegroId === offerId,
      );
      return {
        // As before the common table: our signature of the offer, else the long title from Allegro.
        name: offer?.signature || name,
        size: offer?.size ?? extractSizeFromTitle(name),
        thumbnail: offer?.thumbnail ?? null,
        quantity,
        reason: reason
          ? (reasonTranslations[reason.type] ?? reason.type)
          : null,
      };
    }),
    amount: items.reduce(
      (sum, { price, quantity }) => sum + toGrosze(price.amount) * quantity,
      0,
    ),
    payment: order?.refundMethod === "TRANSFER" ? "COD" : "ALLEGRO",
    // Allegro changes the status some time after we have paid back. An unknown new status is one to look at.
    status:
      order?.refundMethod === "REFUNDED"
        ? "DONE"
        : (ALLEGRO_STATUS[status] ?? "NEEDS_CHECK"),
    problem: null,
    detail: ALLEGRO_DETAILS[status] ?? null,
    codes: [],
    createdAt: allegroReturn.createdAt,
    sentAt,
    // Allegro does not give the day of the delivery.
    deliveredAt: null,
    statusChangedAt: sentAt ?? allegroReturn.createdAt,
  };
}
