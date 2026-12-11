import SubpageHeading from "@/components/admin/SubpageHeading";
import OrdersDataTable from "@/modules/orders/components/tables/OrdersDataTable";
import { Order } from "@/modules/orders/schemas";
import { requirePageUser } from "@/server/auth/guards";
import { getDocumentsFromAdminDB } from "@/server/firestore";

export const revalidate = 0;

export default async function OrdersReadyForShipmentPage() {
  await requirePageUser();

  const orders = await getDocumentsFromAdminDB<Order>("orders", (ref) =>
    ref
      .where("fulfillment.status", "==", "READY_FOR_SHIPMENT")
      .orderBy("createdAt", "desc")
      .limit(60),
  );

  return (
    <>
      <SubpageHeading text="Zamówienia gotowe do wysyłki" />
      <OrdersDataTable orders={orders || []} phase="ready_for_shipment" />
    </>
  );
}
