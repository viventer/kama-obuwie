"use server";

import { requireUser } from "@/server/auth/guards";
import { getDocumentsFromAdminDB } from "@/server/firestore";
import type { Order } from "../schemas";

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
