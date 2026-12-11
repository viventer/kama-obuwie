"use server";

import { revalidatePath } from "next/cache";
import { adminDB } from "@/firebase/firebaseAdmin";
import {
  Category,
  CategorySchema,
  CategoryUpdateDataSchema,
} from "@/firebase/schemas/productsSchemas";
import { requireUser } from "@/server-actions/auth/session";
import { verifyUser } from "../auth/auth";

export const createCategory = async (newCategory: Category) => {
  await verifyUser(["ADMIN", "VERIFIED"]);

  CategorySchema.parse(newCategory);
  const categoryRef = adminDB.collection("categories").doc();

  await categoryRef.set(newCategory);

  revalidatePath("/admin-panel/categories");
  return categoryRef.id;
};

export const updateCategory = async (
  id: string,
  updateData: Partial<Category>,
) => {
  await requireUser(["ADMIN", "VERIFIED"]);

  CategoryUpdateDataSchema.parse(updateData);
  const categoryRef = adminDB.collection("categories").doc(id);
  const categoryDoc = await categoryRef.get();
  if (!categoryDoc.exists) {
    throw new Error("Kategoria nie istnieje.");
  }

  await categoryRef.update(updateData);
  revalidatePath("/admin-panel/categories");
};
