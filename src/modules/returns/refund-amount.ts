/** A line of the order as the amount needs it. `ReturnCard["lines"]` and `CustomerOrder["items"]` fit. */
type PricedLine = {
  lineItemId: string;
  /** Of one pair, in grosze. */
  price: number;
  ordered: number;
  /** Pairs already paid back in other returns of this order. */
  refunded: number;
};

export type RefundSuggestion = {
  products: number;
  delivery: number;
  total: number;
};

/**
 * The refund of spec §4, in grosze: the price of the returned pairs, plus the delivery when nothing of the order stays
 * with the customer, also after an earlier partial return.
 */
export function suggestRefund(
  lines: PricedLine[],
  returned: { lineItemId: string; quantity: number }[],
  deliveryPaid: number,
): RefundSuggestion {
  const quantities = new Map(
    returned.map(({ lineItemId, quantity }) => [lineItemId, quantity]),
  );
  const products = lines.reduce(
    (sum, { lineItemId, price }) =>
      sum + price * (quantities.get(lineItemId) ?? 0),
    0,
  );
  const whole =
    products > 0 &&
    lines.every(
      ({ lineItemId, ordered, refunded }) =>
        refunded + (quantities.get(lineItemId) ?? 0) >= ordered,
    );
  const delivery = whole ? deliveryPaid : 0;
  return { products, delivery, total: products + delivery };
}
