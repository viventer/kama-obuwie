import "server-only";

import { type Actor, authorize } from "@/server/auth/permissions";
import { getDocumentsFromAdminDB } from "@/server/firestore";
import { readDocument } from "@/server/read-document";
import type { LegacyProductWithId } from "../legacy-schemas";
import {
  CategorySchema,
  type CategoryWithId,
  type ProductCreationStage,
  ProductSchema,
  type ProductType,
  type ProductWithId,
  SizingTableSchema,
  type SizingTableWithId,
} from "../schemas";

export async function getProduct(
  actor: Actor,
  id: string,
): Promise<ProductWithId | null> {
  authorize(actor, "panel.access");
  return readDocument<ProductWithId>("products", id, ProductSchema);
}

export async function getSizingTable(
  actor: Actor,
  id: string,
): Promise<SizingTableWithId | null> {
  authorize(actor, "panel.access");
  return readDocument<SizingTableWithId>("sizingTables", id, SizingTableSchema);
}

export async function getCategory(
  actor: Actor,
  id: string,
): Promise<CategoryWithId | null> {
  authorize(actor, "panel.access");
  return readDocument<CategoryWithId>("categories", id, CategorySchema);
}

export type ProductFilter = {
  stages?: ProductCreationStage[];
  type?: ProductType;
  categoryId?: string;
  sizingTableId?: string;
};

export async function listProducts(
  actor: Actor,
  { stages, type, categoryId, sizingTableId }: ProductFilter = {},
): Promise<ProductWithId[]> {
  authorize(actor, "panel.access");
  const products = await getDocumentsFromAdminDB<ProductWithId>(
    "products",
    (ref) => {
      let query: FirebaseFirestore.Query = ref;
      if (type) query = query.where("productType", "==", type);
      if (sizingTableId) {
        query = query.where("sizingTableId", "==", sizingTableId);
      }
      if (stages?.length) query = query.where("creationStage", "in", stages);
      if (categoryId) query = query.where("categoryId", "==", categoryId);
      return query;
    },
  );
  return products ?? [];
}

export async function listCategories(actor: Actor): Promise<CategoryWithId[]> {
  authorize(actor, "panel.access");
  return (await getDocumentsFromAdminDB<CategoryWithId>("categories")) ?? [];
}

export async function listSizingTables(
  actor: Actor,
): Promise<SizingTableWithId[]> {
  authorize(actor, "panel.access");
  return (
    (await getDocumentsFromAdminDB<SizingTableWithId>("sizingTables")) ?? []
  );
}

/** Legacy products without a sizing table, or whose table no longer exists. */
export async function listLegacyProductsWithoutSizingTable(
  actor: Actor,
): Promise<LegacyProductWithId[]> {
  authorize(actor, "panel.access");
  const [products, tables] = await Promise.all([
    getDocumentsFromAdminDB<LegacyProductWithId>("legacyProducts"),
    getDocumentsFromAdminDB<SizingTableWithId>("sizingTables"),
  ]);
  const tableIds = new Set(tables?.map((table) => table.id));
  return (products ?? []).filter(
    (product) => !product.sizingTableId || !tableIds.has(product.sizingTableId),
  );
}
