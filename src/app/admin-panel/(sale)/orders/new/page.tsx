import { redirect } from "next/navigation";
import SubpageHeading from "@/components/admin/SubpageHeading";
import OrdersDataTable from "@/modules/orders/components/tables/OrdersDataTable";
import { syncAllegroOrders } from "@/modules/orders/server/allegroOrders";
import { getOrdersByStatus } from "@/modules/orders/server/queries";
import { requirePageUser } from "@/server/auth/guards";

export const revalidate = 0;

export default async function OrdersNewPage() {
  const actor = await requirePageUser();

  try {
    await syncAllegroOrders(actor);
  } catch (err) {
    console.error("Błąd podczas synchronizacji zamówień z Allegro:", err);
    redirect("/admin-auth/allegro-connect");
  }
  const orders = await getOrdersByStatus(actor, "NEW", 200);

  return (
    <>
      <SubpageHeading text="Nowe zamówienia" />
      <OrdersDataTable orders={orders} phase="new" />
    </>
  );
}
