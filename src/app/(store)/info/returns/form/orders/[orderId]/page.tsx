import { notFound, redirect } from "next/navigation";
import ReturnForm from "@/modules/returns/components/store/ReturnForm";
import { getCustomerOrders } from "@/modules/returns/server/queries";

/** Shoes, quantities, reasons, the account and the summary of one order. */
export default async function ReturnOrderPage({
  params,
}: {
  params: Promise<{ orderId: string }>;
}) {
  const [{ orderId }, orders] = await Promise.all([
    params,
    getCustomerOrders(),
  ]);
  if (!orders) redirect("/info/returns/form?problem=session");
  const order = orders.find(({ id }) => id === orderId);
  if (!order) notFound();
  if (order.refusal) redirect("/info/returns/form/orders?all=1");
  return <ReturnForm order={order} hasOtherOrders={orders.length > 1} />;
}
