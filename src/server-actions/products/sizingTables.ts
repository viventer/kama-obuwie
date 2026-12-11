"use server";

import { adminDB } from "@/firebase/firebaseAdmin";
import {
  SizingTable,
  SizingTableSchema,
  SizingTableUpdateDataSchema,
} from "@/firebase/schemas/productsSchemas";
import { requireUser } from "@/server/auth/guards";

export const createSizingTable = async (newSizingTable: SizingTable) => {
  await requireUser();

  SizingTableSchema.parse(newSizingTable);
  const sizingTableRef = adminDB.collection("sizingTables").doc();

  await sizingTableRef.set(newSizingTable);

  return sizingTableRef.id;
};

export const updateSizingTable = async (
  id: string,
  updateData: Partial<SizingTable>,
) => {
  await requireUser();

  SizingTableUpdateDataSchema.parse(updateData);
  const sizingTableRef = adminDB.collection("sizingTables").doc(id);
  const sizingTableDoc = await sizingTableRef.get();

  if (!sizingTableDoc.exists) {
    throw new Error("Tabela rozmiarów nie istnieje.");
  }

  await sizingTableRef.update(updateData);
};
