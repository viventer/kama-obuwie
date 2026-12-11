import { redirect } from "next/navigation";
import SubpageHeading from "@/components/admin/SubpageHeading";
import OrdersDataTable from "@/modules/orders/components/tables/OrdersDataTable";
import { Order } from "@/modules/orders/schemas";
import { syncAllegroOrders } from "@/modules/orders/server/allegroOrders";
import { requirePageUser } from "@/server/auth/guards";
import { getDocumentsFromAdminDB } from "@/server/firestore";

export const revalidate = 0;

export default async function OrdersNewPage() {
  await requirePageUser();

  try {
    await syncAllegroOrders();
  } catch (err) {
    console.error("Błąd podczas synchronizacji zamówień z Allegro:", err);
    redirect("/admin-auth/allegro-connect");
  }
  const orders = await getDocumentsFromAdminDB<Order>("orders", (ref) =>
    ref
      .where("fulfillment.status", "==", "NEW")
      .orderBy("createdAt", "desc")
      .limit(200),
  );

  return (
    <>
      <SubpageHeading text="Nowe zamówienia" />
      <OrdersDataTable orders={orders || []} phase="new" />
    </>
  );
}
