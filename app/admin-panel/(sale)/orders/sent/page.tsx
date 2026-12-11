import SubpageHeading from "@/components/adminPanel/global/SubpageHeading";
import OrdersDataTable from "@/components/adminPanel/orders/tables/OrdersDataTable";
import { getDocumentsFromAdminDB } from "@/firebase/getters";
import { Order } from "@/firebase/schemas/ordersSchemas";
import { requirePageUser } from "@/server-actions/auth/pageUser";

export const revalidate = 0;

export default async function OrdersSentPage() {
  await requirePageUser();

  const orders = await getDocumentsFromAdminDB<Order>("orders", (ref) =>
    ref
      .where("fulfillment.status", "==", "SENT")
      .orderBy("createdAt", "desc")
      .limit(60),
  );

  return (
    <>
      <SubpageHeading text="Zamówienia wysłane" />
      <OrdersDataTable orders={orders || []} phase="sent" />
    </>
  );
}
