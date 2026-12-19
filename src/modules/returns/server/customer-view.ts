import "server-only";

import { getPolandDateString } from "@/lib/datetime";
import { toGrosze } from "@/lib/money";
import type { StoredOrder } from "@/modules/orders/schemas";
import { countReported, getOrderRefusal, getReturnUntil } from "../eligibility";
import { suggestRefund } from "../refund-amount";
import type {
  CustomerOrder,
  CustomerReportedItem,
  CustomerReturn,
  StoredStoreReturn,
} from "../schemas";
import { getPricedLines } from "./order-lines";

// What leaves the server for the customer's form. Every field is picked by hand: an order holds an address, a phone and
// payment data that the form does not need, and a return holds notes of the employees.

const deliveryPaid = (order: StoredOrder) =>
  toGrosze(order.delivery?.cost?.amount ?? "0");

export function toCustomerOrder(
  order: StoredOrder,
  returns: StoredStoreReturn[],
  now: Date,
): CustomerOrder {
  const { buyer } = order;
  const reported = countReported(returns);
  return {
    id: order.id,
    number: order.number ?? "",
    customerName:
      [buyer.firstName, buyer.lastName].filter(Boolean).join(" ") ||
      (buyer.companyName ?? ""),
    email: buyer.email,
    deliveredAt: order.deliveredAt ?? null,
    returnUntil: getReturnUntil(order),
    cashOnDelivery: order.paymentType === "COD",
    delivery: deliveryPaid(order),
    refusal: getOrderRefusal(order, returns, getPolandDateString(now)),
    items: getPricedLines(order, returns).map(
      ({ refundedAt: _refundedAt, ...line }) => ({
        ...line,
        available: Math.max(
          0,
          line.ordered - (reported.get(line.lineItemId) ?? 0),
        ),
        reported: returns.flatMap((storeReturn) =>
          toReportedItems(storeReturn, line.lineItemId, now),
        ),
      }),
    ),
  };
}

/** One return can give two entries of a line: pairs that were paid back and declared ones that did not come. */
function toReportedItems(
  storeReturn: StoredStoreReturn,
  lineItemId: string,
  now: Date,
): CustomerReportedItem[] {
  const { id, items, refund, status } = storeReturn;
  const quantityIn = (lines: { lineItemId: string; quantity: number }[]) =>
    lines.find((line) => line.lineItemId === lineItemId)?.quantity ?? 0;
  const refunded = status === "DONE" ? quantityIn(refund?.lines ?? []) : 0;
  const other = quantityIn(items) - refunded;
  return [
    ...(refunded > 0
      ? [
          {
            returnId: id,
            quantity: refunded,
            state: "REFUNDED" as const,
            date: refund?.refundedAt ?? storeReturn.statusChangedAt,
            codeExpiresAt: null,
          },
        ]
      : []),
    ...(other > 0
      ? [
          {
            returnId: id,
            quantity: other,
            ...getReportedState(storeReturn, now),
          },
        ]
      : []),
  ];
}

function getReportedState(
  { createdAt, inpost, problem, rejection, status }: StoredStoreReturn,
  now: Date,
): Pick<CustomerReportedItem, "state" | "date" | "codeExpiresAt"> {
  const codeExpiresAt = inpost.at(-1)?.expiresAt ?? null;
  if (status === "REJECTED") {
    return {
      state: "REJECTED",
      date: rejection?.at ?? createdAt,
      codeExpiresAt: null,
    };
  }
  if (status === "EXPIRED" || status === "CREATED") {
    // The code stops working at once, but the job marks the return two days later (`runReturnsJob`).
    const expired =
      status === "EXPIRED" ||
      (codeExpiresAt !== null && new Date(codeExpiresAt) < now);
    return {
      state: expired ? "EXPIRED" : "CODE",
      date: createdAt,
      codeExpiresAt,
    };
  }
  return {
    state: problem === "NO_CODE" ? "NO_CODE" : "IN_PROGRESS",
    date: createdAt,
    codeExpiresAt: null,
  };
}

/** `returns` are all store returns of the order. */
export function toCustomerReturn(
  storeReturn: StoredStoreReturn,
  order: StoredOrder,
  returns: StoredStoreReturn[],
  now: Date,
): CustomerReturn {
  const reported = getReportedState(storeReturn, now);
  const state = storeReturn.status === "DONE" ? "REFUNDED" : reported.state;
  const lines = getPricedLines(order, returns, storeReturn.id);
  const { products, delivery } = suggestRefund(
    lines,
    storeReturn.items,
    deliveryPaid(order),
  );
  return {
    id: storeReturn.id,
    orderNumber: storeReturn.orderNumber,
    email: storeReturn.customer.email,
    state,
    code: state === "CODE" ? (storeReturn.inpost.at(-1)?.code ?? null) : null,
    codeExpiresAt: reported.codeExpiresAt,
    items: storeReturn.items.flatMap(({ lineItemId, quantity }) => {
      const line = lines.find((item) => item.lineItemId === lineItemId);
      return line
        ? {
            name: line.name,
            size: line.size,
            quantity,
            value: line.price * quantity,
          }
        : [];
    }),
    products,
    delivery,
  };
}
