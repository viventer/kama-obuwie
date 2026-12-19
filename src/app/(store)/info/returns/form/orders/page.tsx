import { redirect } from "next/navigation";
import OrderChoice from "@/modules/returns/components/store/OrderChoice";
import { getCustomerOrders } from "@/modules/returns/server/queries";

/** The orders of the session. With one order the component shows its products or why it cannot be returned. */
export default async function ReturnOrdersPage() {
  const orders = await getCustomerOrders();
  if (!orders) redirect("/info/returns/form?problem=session");
  return <OrderChoice orders={orders} />;
}
