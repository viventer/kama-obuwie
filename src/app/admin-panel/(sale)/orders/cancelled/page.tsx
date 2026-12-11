import SubpageHeading from "@/components/admin/SubpageHeading";
import OrdersDataTable from "@/modules/orders/components/tables/OrdersDataTable";
import { getOrdersByStatus } from "@/modules/orders/server/queries";
import { requirePageUser } from "@/server/auth/guards";

export const revalidate = 0;

export default async function OrdersCancelledPage() {
  const actor = await requirePageUser();

  const orders = await getOrdersByStatus(actor, "CANCELLED");

  return (
    <>
      <SubpageHeading text="Zamówienia anulowane" />
      <OrdersDataTable orders={orders} phase="cancelled" />
    </>
  );
}
