"use client";

import type { CustomerOrder } from "@/modules/returns/schemas";

/**
 * F8 K1. "Produkty" with the summary. Amounts: `suggestRefund(order.items, chosen, order.delivery)`. Posts to
 * `/api/returns`, then opens `/info/returns/form/done/<returnId>`. 401 means that the session has ended.
 */
export default function ReturnForm({
  order: _order,
  hasOtherOrders: _hasOtherOrders,
}: {
  order: CustomerOrder;
  hasOtherOrders: boolean;
}) {
  return <h1 className="text-2xl font-medium">Co chcesz zwrócić?</h1>;
}
