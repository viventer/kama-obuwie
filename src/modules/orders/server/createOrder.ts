import "server-only";

import { syncOffersAvailabilityInternal } from "@/modules/offers/server/availability";
import { reconcileOrderSale } from "@/modules/stats/server/salesStats";
import { adminDB } from "@/server/firebase";
import { Order, OrderSchema } from "../schemas";

export async function syncOrderSaleStats(orderId: string) {
  try {
    await reconcileOrderSale(orderId);
  } catch (error) {
    console.error(
      `[sales-stats] Nie udało się zaktualizować statystyk zamówienia ${orderId}`,
      error,
    );
  }
}

/**
 * No access check: guest checkout and the Allegro order sync create orders without a panel session. Never export it
 * from a "use server" file.
 */
export const createOrder = async (newOrder: Order) => {
  const orderToSave: Order = {
    ...newOrder,
    statusChangedAt: new Date().toISOString(),
  };

  OrderSchema.parse(orderToSave);

  const orderRef = adminDB.collection("orders").doc();

  await orderRef.set(orderToSave);

  await syncOffersAvailabilityInternal(
    orderToSave.lineItems,
    orderToSave.salesChannel,
    "order",
  );

  await syncOrderSaleStats(orderRef.id);

  return orderRef.id;
};
