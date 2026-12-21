import "server-only";

import {
  type AllegroPaymentRefund,
  fetchPaymentRefunds,
} from "@/integrations/allegro/refunds";
import { fetchParcels } from "@/integrations/allegro/tracking";
import { getPolandDateString } from "@/lib/datetime";
import { toGrosze } from "@/lib/money";
import type { StoredOrder } from "@/modules/orders/schemas";
import { getOrdersByAllegroIds } from "@/modules/orders/server/queries";
import type { Actor } from "@/server/auth/permissions";
import type { AllegroRefund, OrderContext } from "../types";
import { isoTime } from "./conversation";
import { itemStatusLabel, parcelStatusLabel } from "./labels";

/** The saved order and what Allegro says about its money. */
export type OrderData = {
  stored: StoredOrder;
  /** Null: unknown. */
  refunds: AllegroPaymentRefund[] | null;
};

export const shortOrderNumber = (allegroOrderId: string | null) =>
  allegroOrderId?.slice(0, 8) ?? null;

/** Null when the app does not have the order. Never throws because of Allegro. */
export async function readOrderData(
  actor: Actor,
  allegroOrderId: string | null,
): Promise<OrderData | null> {
  if (!allegroOrderId) return null;
  const [stored] = await getOrdersByAllegroIds(actor, [allegroOrderId]);
  return stored ? { stored, refunds: await readRefunds(stored) } : null;
}

async function readRefunds(
  order: StoredOrder,
): Promise<AllegroPaymentRefund[] | null> {
  const paymentId = order.allegroPayment?.id;
  if (!paymentId) return null;
  const answer = await fetchPaymentRefunds(paymentId).catch(() => null);
  if (
    !answer ||
    answer.unreadable > 0 ||
    answer.items.some(({ createdAt }) => Number.isNaN(Date.parse(createdAt)))
  )
    return null;
  // Our refund that Allegro does not list, e.g. a transfer for a cash-on-delivery order: "no refund" would be untrue.
  const isElsewhere =
    answer.items.length === 0 && order.refund && order.refund.type !== "NONE";
  return isElsewhere ? null : answer.items;
}

export async function toOrderContext({
  stored,
  refunds: made,
}: OrderData): Promise<OrderContext> {
  const total = toGrosze(stored.summary.totalToPay.amount);
  const refunds =
    made?.map((refund) => toRefund(refund, stored, total)) ?? null;
  const refunded = (refunds ?? []).reduce((sum, { amount }) => sum + amount, 0);
  const missing = outOfStockLines(stored);
  return {
    id: stored.id,
    number: shortOrderNumber(stored.allegroId) ?? stored.number ?? "",
    orderedAt: stored.createdAt,
    total,
    isSmart: stored.delivery?.smart ?? false,
    items: stored.lineItems.map(({ id, offer, quantity, price }) => ({
      name: offer.name ?? offer.signature,
      size: offer.size,
      quantity,
      price: toGrosze(price.amount),
      status: missing.has(id)
        ? "anulowane, brak na stanie"
        : itemStatusLabel(stored.fulfillment?.status),
    })),
    shipment: await readShipment(stored),
    refunds,
    refundState:
      refunds &&
      (refunded === 0 ? "NONE" : refunded >= total ? "FULL" : "PARTIAL"),
  };
}

/** Lines refunded in the panel because the size was not in stock. Only our refund knows the reason. */
const outOfStockLines = ({ refund, lineItems }: StoredOrder): Set<string> =>
  new Set(
    refund?.reason !== "PRODUCT_NOT_AVAILABLE" || refund.type === "NONE"
      ? []
      : refund.type === "FULL"
        ? lineItems.map(({ id }) => id)
        : refund.lineItems?.map(({ id }) => id),
  );

function toRefund(
  refund: AllegroPaymentRefund,
  order: StoredOrder,
  total: number,
): AllegroRefund {
  const amount = toGrosze(refund.totalValue.amount);
  // A line counts as refunded only for a whole piece. A part of its price is a discount, not a cancelled size.
  const covered = order.lineItems.filter(({ id, price }) =>
    refund.lineItems?.some(
      (line) =>
        line.id === id &&
        ((line.quantity ?? 0) > 0 ||
          (line.value &&
            toGrosze(line.value.amount) >= toGrosze(price.amount))),
    ),
  );
  const sizes = [...new Set(covered.flatMap(({ offer }) => offer.size ?? []))];
  const missing = outOfStockLines(order);
  const isMissing =
    covered.length > 0 && covered.every(({ id }) => missing.has(id));
  const scope =
    amount >= total
      ? "całe zamówienie"
      : sizes.length > 0
        ? `${sizes.length === 1 ? "rozmiar" : "rozmiary"} ${sizes.join(", ")}`
        : "część zamówienia";
  return {
    amount,
    day: getPolandDateString(new Date(refund.createdAt)),
    sizes,
    scope: isMissing ? `${scope} (brak na stanie)` : scope,
  };
}

/** The carrier saved for a parcel made straight in InPost → its id in Allegro. */
const carrierIdOf = (carrier: string): string =>
  carrier === "Inpost" ? "INPOST" : carrier;

async function readShipment({
  shipment,
}: StoredOrder): Promise<OrderContext["shipment"]> {
  const numbers = shipment?.parcelNumbers ?? [];
  if (!shipment?.carrier || numbers.length === 0) return null;
  const carrierId = carrierIdOf(shipment.carrier);
  const parcels = await fetchParcels(carrierId, numbers.slice(0, 20)).catch(
    () => [],
  );
  const first = parcels.find(({ waybill }) => waybill === numbers[0]);
  // Several parcels are delivered when the last one is.
  const deliveries = numbers.map(
    (number) =>
      parcels.find(({ waybill }) => waybill === number)?.deliveredAt ?? null,
  );
  const deliveredAt = deliveries.includes(null)
    ? null
    : (deliveries
        .filter((at) => at !== null)
        .map(isoTime)
        .sort()
        .at(-1) ?? null);
  return {
    carrier: carrierId === "INPOST" ? "InPost" : carrierId,
    number: numbers.join(", "),
    status: parcelStatusLabel(first?.status?.code),
    at: first?.status ? isoTime(first.status.occurredAt) : null,
    deliveredAt,
  };
}
