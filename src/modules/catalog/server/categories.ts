"use server";

import { revalidatePath } from "next/cache";
import { requireUser } from "@/server/auth/guards";
import { adminDB } from "@/server/firebase";
import { Category, CategorySchema, CategoryUpdateDataSchema } from "../schemas";

export const createCategory = async (newCategory: Category) => {
  await requireUser();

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
  await requireUser();

  CategoryUpdateDataSchema.parse(updateData);
  const categoryRef = adminDB.collection("categories").doc(id);
  const categoryDoc = await categoryRef.get();
  if (!categoryDoc.exists) {
    throw new Error("Kategoria nie istnieje.");
  }

  await categoryRef.update(updateData);
  revalidatePath("/admin-panel/categories");
};
