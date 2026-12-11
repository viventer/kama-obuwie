import SubpageHeading from "@/components/admin/SubpageHeading";
import OrdersDataTable from "@/modules/orders/components/tables/OrdersDataTable";
import { getOrdersByStatus } from "@/modules/orders/server/queries";
import { requirePageUser } from "@/server/auth/guards";

export const revalidate = 0;

export default async function OrdersSentPage() {
  const actor = await requirePageUser();

  const orders = await getOrdersByStatus(actor, "SENT");

  return (
    <>
      <SubpageHeading text="Zamówienia wysłane" />
      <OrdersDataTable orders={orders} phase="sent" />
    </>
  );
}
