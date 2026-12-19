import "server-only";

import { publishSoldStock, takeStock } from "@/modules/offers/server/service";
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

  // The order and its stock are saved together, so two customers cannot buy the same pair.
  const sold = await adminDB.runTransaction(async (transaction) => {
    const taken = await takeStock(transaction, orderToSave.lineItems, {
      refuseShortage: orderToSave.salesChannel === "DTC",
    });
    transaction.set(orderRef, orderToSave);
    return taken;
  });

  await publishSoldStock(sold, orderToSave.salesChannel);

  await syncOrderSaleStats(orderRef.id);

  return orderRef.id;
};
