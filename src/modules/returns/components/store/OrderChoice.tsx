import type { CustomerOrder } from "@/modules/returns/schemas";

/** F8 K1. "Wybór zamówienia" and every reason why an order cannot be chosen (`refusal`, `reported`). */
export default function OrderChoice({
  orders: _orders,
}: {
  orders: CustomerOrder[];
}) {
  return (
    <h1 className="text-2xl font-medium">Z którego zamówienia zwracasz?</h1>
  );
}
