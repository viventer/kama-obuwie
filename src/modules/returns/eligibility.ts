import { addCalendarDays, getPolandDateString } from "@/lib/datetime";
import type { StoredOrder } from "@/modules/orders/schemas";
import type { OrderRefusal, StoreReturn } from "./schemas";

/** The deadline shown on the page. */
export const RETURN_DAYS = 30;
/** Returns are accepted this long, without telling the customer (spec §3.2). */
export const ACCEPTED_DAYS = 60;

type DatedOrder = Pick<
  StoredOrder,
  "createdAt" | "deliveredAt" | "fulfillment" | "shipment" | "statusChangedAt"
>;

/**
 * When the order left us, null before that: the change of status to SENT, then the day of the label, and the day of the
 * order for the oldest ones that have neither.
 */
export function getSentAt(order: DatedOrder): string | null {
  const status = order.fulfillment?.status;
  if (status === "SENT" && order.statusChangedAt) return order.statusChangedAt;
  return status === "SENT" || status === "PICKED_UP" || status === "RETURNED"
    ? (order.shipment?.createdAt ?? order.createdAt)
    : null;
}

/** Days count from the delivery. `deliveredAt` is known once a guest opened the order and InPost answered, else the send date counts. */
export function getReturnUntil(order: DatedOrder): string | null {
  const from = order.deliveredAt ?? getSentAt(order);
  return (
    from && addCalendarDays(getPolandDateString(new Date(from)), RETURN_DAYS)
  );
}

/** Pairs per order line that can no longer be reported: reported ones, whatever happened next, and added by us. */
export function countReported(
  returns: Pick<StoreReturn, "items" | "refund">[],
): Map<string, number> {
  const counts = new Map<string, number>();
  for (const { items, refund } of returns) {
    const perReturn = new Map(items.map((i) => [i.lineItemId, i.quantity]));
    for (const { lineItemId, quantity } of refund?.lines ?? []) {
      perReturn.set(
        lineItemId,
        Math.max(quantity, perReturn.get(lineItemId) ?? 0),
      );
    }
    for (const [id, quantity] of perReturn) {
      counts.set(id, (counts.get(id) ?? 0) + quantity);
    }
  }
  return counts;
}

/** Why the form does not take a return of this order (spec §3.2), or null. `today` is a Polish date, YYYY-MM-DD. */
export function getOrderRefusal(
  order: DatedOrder & Pick<StoredOrder, "lineItems">,
  returns: Pick<StoreReturn, "items" | "refund">[],
  today: string,
): OrderRefusal | null {
  if (order.fulfillment?.status === "CANCELLED") return "CANCELLED";
  const from = order.deliveredAt ?? getSentAt(order);
  if (!from || !getSentAt(order)) return "NOT_SENT";
  const reported = countReported(returns);
  if (
    order.lineItems.every(
      ({ id, quantity }) => (reported.get(id) ?? 0) >= quantity,
    )
  )
    return "ALL_REPORTED";
  return today >
    addCalendarDays(getPolandDateString(new Date(from)), ACCEPTED_DAYS)
    ? "TOO_LATE"
    : null;
}
