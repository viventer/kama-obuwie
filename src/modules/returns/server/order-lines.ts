import "server-only";

import { toGrosze } from "@/lib/money";
import type { StoredOrder } from "@/modules/orders/schemas";
import type { StoredStoreReturn } from "../schemas";

/** Order lines for `suggestRefund`. `refunded` counts the other returns, also while P24 has not confirmed them. */
export function getPricedLines(
  order: Pick<StoredOrder, "lineItems">,
  returns: StoredStoreReturn[],
  exceptReturnId?: string,
) {
  const paidBack = returns.flatMap(({ id, refund }) =>
    id !== exceptReturnId && refund && refund.status !== "REFUSED"
      ? refund.lines.map((line) => ({
          ...line,
          refundedAt: refund.refundedAt ?? null,
        }))
      : [],
  );
  return order.lineItems.map(({ id, offer, price, quantity }) => {
    const lines = paidBack.filter(({ lineItemId }) => lineItemId === id);
    return {
      lineItemId: id,
      offerId: offer.id,
      name: offer.name ?? offer.signature,
      size: offer.size,
      thumbnail: offer.thumbnail,
      price: toGrosze(price.amount),
      ordered: quantity,
      refunded: lines.reduce((sum, line) => sum + line.quantity, 0),
      refundedAt: lines.at(-1)?.refundedAt ?? null,
    };
  });
}
