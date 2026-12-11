import SubpageHeading from "@/components/admin/SubpageHeading";
import OrdersDataTable from "@/modules/orders/components/tables/OrdersDataTable";
import { getOrdersByStatus } from "@/modules/orders/server/queries";
import { requirePageUser } from "@/server/auth/guards";

export const revalidate = 0;

export default async function OrdersProcessingPage() {
  const actor = await requirePageUser();

  const orders = await getOrdersByStatus(actor, "PROCESSING");

  return (
    <>
      <SubpageHeading text="Zamówienia w realizacji" />
      <OrdersDataTable orders={orders} phase="processing" />
    </>
  );
}
