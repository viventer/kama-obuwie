import { getOrderStatusCounts } from "@/modules/stats/server/queries";
import type { Actor } from "@/server/auth/permissions";
import OrdersStatusWidget from "./OrdersStatusWidget";

export default async function OrdersStatusSection({ actor }: { actor: Actor }) {
  const orders = await getOrderStatusCounts(actor);
  return <OrdersStatusWidget counts={orders.counts} error={orders.error} />;
}
