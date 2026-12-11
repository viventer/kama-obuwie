import type { StoredOrder } from "@/modules/orders/schemas";

/** How the customer gets the money back, or why there is nothing to send. */
export type RefundMethod =
  | "ALLEGRO"
  | "TRANSFER"
  | "CLOSED_ACCOUNT"
  | "REFUNDED"
  | "NO_PAYMENT";

type RefundableOrder = Pick<
  StoredOrder,
  "salesChannel" | "allegroId" | "allegroPayment" | "refund"
>;

/** An order with a payment opens the refund form. The form can still be refused, see `getRefundMethod`. */
export function hasAllegroPayment({
  allegroPayment,
}: Pick<StoredOrder, "allegroPayment">): boolean {
  return Boolean(allegroPayment?.paidAmount && allegroPayment.id);
}

export function getRefundMethod(order: RefundableOrder): RefundMethod {
  // D-AL2-1: the AL2 account is closed, nothing is sent to it.
  if (order.salesChannel === "AL2") return "CLOSED_ACCOUNT";
  if (order.refund && order.refund.type !== "NONE") return "REFUNDED";
  if (order.salesChannel !== "AL1" || !order.allegroId) return "NO_PAYMENT";
  if (order.allegroPayment?.type === "CASH_ON_DELIVERY") return "TRANSFER";
  return hasAllegroPayment(order) &&
    Number(order.allegroPayment?.paidAmount?.amount) > 0
    ? "ALLEGRO"
    : "NO_PAYMENT";
}

export const REFUND_REFUSALS: Record<
  Exclude<RefundMethod, "ALLEGRO">,
  string
> = {
  TRANSFER:
    "Jest to zamówienie za pobraniem, dlatego zwrot przez Allegro Finanse nie jest możliwy.",
  CLOSED_ACCOUNT: "Konto Allegro AL2 jest zamknięte. Nie można zwrócić wpłaty.",
  REFUNDED: "Wpłata za to zamówienie została już zwrócona.",
  NO_PAYMENT:
    "Nie można zwrócić wpłaty, ponieważ zamówienie nie ma opłaconej kwoty.",
};
