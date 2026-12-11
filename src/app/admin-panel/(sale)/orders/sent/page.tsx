import SubpageHeading from "@/components/admin/SubpageHeading";
import OrdersDataTable from "@/modules/orders/components/tables/OrdersDataTable";
import { Order } from "@/modules/orders/schemas";
import { requirePageUser } from "@/server/auth/guards";
import { getDocumentsFromAdminDB } from "@/server/firestore";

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
