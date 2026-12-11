import SubpageHeading from "@/components/admin/SubpageHeading";
import OrdersDataTable from "@/modules/orders/components/tables/OrdersDataTable";
import { getOrdersByStatus } from "@/modules/orders/server/queries";
import { requirePageUser } from "@/server/auth/guards";

export const revalidate = 0;

export default async function OrdersReadyForShipmentPage() {
  const actor = await requirePageUser();

  const orders = await getOrdersByStatus(actor, "READY_FOR_SHIPMENT");

  return (
    <>
      <SubpageHeading text="Zamówienia gotowe do wysyłki" />
      <OrdersDataTable orders={orders} phase="ready_for_shipment" />
    </>
  );
}
