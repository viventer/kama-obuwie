import "server-only";

import { syncOffersAvailabilityInternal } from "@/modules/offers/server/service";
import { adminDB } from "@/server/firebase";
import { Order, OrderSchema } from "../schemas";
import { syncOrderSaleStats } from "./saleStats";

/**
 * No access check: guest checkout and the Allegro order sync create orders without a panel session. Never export it
 * from a "use server" file.
 */
export const createOrder = async (newOrder: Order) => {
  const orderToSave: Order = {
    ...newOrder,
    buyerEmailLower: newOrder.buyer.email.toLowerCase(),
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
