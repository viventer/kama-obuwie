import { getOrderStatusCounts } from "@/modules/stats/server/queries";
import OrdersStatusWidget from "./OrdersStatusWidget";

export default async function OrdersStatusSection() {
  const orders = await getOrderStatusCounts();
  return <OrdersStatusWidget counts={orders.counts} error={orders.error} />;
}
