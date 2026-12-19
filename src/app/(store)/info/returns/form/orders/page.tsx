import { redirect } from "next/navigation";
import OrderChoice from "@/modules/returns/components/store/OrderChoice";
import { getCustomerOrders } from "@/modules/returns/server/queries";

/**
 * The orders of the session. With exactly one order that can be returned its products open at once, even when other
 * orders cannot be returned (they stay one click away, with `?all=1`). With none, the cards say why.
 */
export default async function ReturnOrdersPage({
  searchParams,
}: {
  searchParams: Promise<{ all?: string }>;
}) {
  const [orders, { all }] = await Promise.all([
    getCustomerOrders(),
    searchParams,
  ]);
  if (!orders) redirect("/info/returns/form?problem=session");
  const open = orders.filter(({ refusal }) => !refusal);
  const [only] = open;
  if (only && open.length === 1 && !all) {
    redirect(`/info/returns/form/orders/${only.id}`);
  }
  return <OrderChoice orders={orders} />;
}
