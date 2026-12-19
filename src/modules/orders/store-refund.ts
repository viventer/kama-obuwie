import { pln, toGrosze } from "@/lib/money";
import type { Refund, StoredOrder, StoreRefund } from "./schemas";

/** Refunds that were made or may have been made, in grosze. A refused one frees its amount. */
export function getReservedRefund(
  refund: Refund | undefined,
  exceptReturnId?: string,
): number {
  return Object.entries(refund?.storeRefunds ?? {}).reduce(
    (sum, [returnId, { status, amount }]) =>
      returnId === exceptReturnId || status === "REFUSED" ? sum : sum + amount,
    0,
  );
}

/**
 * The order's `refund` after one store return changed. `type` and `amount` count only refunds that are DONE: FULL when
 * every pair of the order was returned, NONE while nothing is paid back.
 */
export function withStoreRefund(
  order: Pick<StoredOrder, "refund" | "lineItems">,
  returnId: string,
  storeRefund: StoreRefund,
): Refund {
  const storeRefunds = {
    ...order.refund?.storeRefunds,
    [returnId]: storeRefund,
  };
  const done = Object.values(storeRefunds).filter(
    ({ status }) => status === "DONE",
  );
  if (done.length === 0) return { type: "NONE", storeRefunds };

  const lineItems = order.lineItems.flatMap(({ id, price }) => {
    const quantity = done
      .flatMap(({ lines }) => lines)
      .reduce((sum, line) => (line.id === id ? sum + line.quantity : sum), 0);
    return quantity > 0
      ? {
          id,
          type: "AMOUNT" as const,
          quantity,
          value: pln(toGrosze(price.amount) * quantity),
        }
      : [];
  });
  const sum = (key: "amount" | "delivery") =>
    pln(done.reduce((total, refund) => total + refund[key], 0));
  return {
    type: order.lineItems.every(
      ({ id, quantity }) =>
        (lineItems.find((line) => line.id === id)?.quantity ?? 0) >= quantity,
    )
      ? "FULL"
      : "PARTIAL",
    amount: sum("amount"),
    delivery: sum("delivery"),
    reason: "REFUND",
    lineItems,
    storeRefunds,
  };
}
