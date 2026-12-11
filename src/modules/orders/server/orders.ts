"use server";

import { requireUser } from "@/server/auth/guards";
import { adminDB } from "@/server/firebase";
import { getDocumentsFromAdminDB } from "@/server/firestore";
import { Order, OrderSchema } from "../schemas";
import { syncOrderSaleStats } from "./createOrder";

export const updateOrder = async (id: string, updateData: Partial<Order>) => {
  await requireUser();

  const orderRef = adminDB.collection("orders").doc(id);
  const orderDoc = await orderRef.get();
  if (!orderDoc.exists) {
    throw new Error("Zamówienie nie istnieje.");
  }

  const before = orderDoc.data() as Order;
  const nextStatus = updateData.fulfillment?.status;
  const statusChanged =
    nextStatus != null && nextStatus !== before.fulfillment?.status;

  // stats ustawia wyłącznie reconcileOrderSale. Pole z patcha klienta
  // nadpisałoby kwoty używane przy cofaniu sprzedaży.
  const updateWithoutStats: Partial<Order> = { ...updateData };
  delete updateWithoutStats.stats;

  const patch: Partial<Order> = statusChanged
    ? { ...updateWithoutStats, statusChangedAt: new Date().toISOString() }
    : updateWithoutStats;

  OrderSchema.partial().parse(patch);
  if (Object.keys(patch).length > 0) {
    await orderRef.update(patch);
  }

  await syncOrderSaleStats(id);
};

export const getOrders = async (lastOrderId?: string) => {
  await requireUser();

  if (lastOrderId) {
    // Pobierz dokument o podanym ID, aby uzyskać jego createdAt
    const lastOrderDoc = await adminDB
      .collection("orders")
      .doc(lastOrderId)
      .get();
    if (!lastOrderDoc.exists) {
      throw new Error("Zamówienie o podanym ID nie istnieje.");
    }
    const lastOrderData = lastOrderDoc.data();

    // Pobierz zamówienia starsze niż to o podanym ID
    return await getDocumentsFromAdminDB<Order>("orders", (colRef) => {
      return colRef
        .orderBy("createdAt", "desc")
        .startAfter(lastOrderData?.createdAt)
        .limit(60);
    });
  }

  // Pobierz 60 najnowszych zamówień
  return await getDocumentsFromAdminDB<Order>("orders", (colRef) => {
    return colRef.orderBy("createdAt", "desc").limit(60);
  });
};

export const getOrderByAllegroId = async (allegroId: string) => {
  await requireUser();

  const orders = await getDocumentsFromAdminDB<Order>("orders", (ref) =>
    ref.where("allegroId", "==", allegroId).limit(1),
  );

  if (!orders) {
    throw new Error("Zamówienie o podanym ID nie istnieje.");
  }

  return orders[0];
};
