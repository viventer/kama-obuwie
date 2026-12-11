import { DELETE as deleteProductRoute } from "@/app/api/(products)/products/[id]/route";
import { getDocumentFromAdminDB } from "@/firebase/getters";
import type { CategoryWithId } from "@/firebase/schemas/productsSchemas";
import { getProductsListingData } from "@/server-actions/products/products";
import { getStoreProductPageData } from "@/server-actions/store/getStoreProductPageData";
import { asRole } from "../support/session";
import { callRoute, type RouteHandler } from "../support/route";

export type StoreCategory = {
  id: string;
  name: string;
  rootCategory: string;
};

export type StoreListingRow = {
  id: string;
  isActive: boolean;
  price: string;
  categoryId?: string;
  colorVariantName: string;
};

export type StoreProductView = {
  productId: string;
  manufacturerCode: string;
  categoryId: string;
  categoryName: string;
  rootCategory: string;
};

/** The category the storefront listing page loads before the products. */
export async function readStoreCategory(
  id: string,
): Promise<StoreCategory | null> {
  const { data } = await getDocumentFromAdminDB<CategoryWithId>(
    "categories",
    id,
  );
  if (!data) return null;
  return { id: data.id, name: data.name, rootCategory: data.rootCategory };
}

/** Category listing used by the home page and `/listing/[categoryId]`. */
export async function listStoreCategory(
  categoryId: string,
): Promise<StoreListingRow[]> {
  const byCategory = await getProductsListingData([categoryId]);
  return (byCategory[categoryId] ?? []).map((row) => ({
    id: row.id,
    isActive: row.isActive,
    price: row.price,
    categoryId: row.categoryId,
    colorVariantName: row.colorVariantName,
  }));
}

/** Storefront product page. `null` = no data (the storefront calls `notFound`). */
export async function readStoreProduct(
  id: string,
): Promise<StoreProductView | null> {
  const page = await getStoreProductPageData({ id });
  if (!page) return null;
  return {
    productId: page.productData.id,
    manufacturerCode: page.productData.manufacturerCode,
    categoryId: page.category.id,
    categoryName: page.category.name,
    rootCategory: page.category.rootCategory,
  };
}

/** The same `DELETE /api/products/[id]` the panel uses. */
export async function deleteStoreProduct(
  id: string,
): Promise<{ status: number }> {
  return asRole("ADMIN", async (session) => {
    const result = await callRoute(deleteProductRoute as RouteHandler, {
      method: "DELETE",
      path: `/api/products/${id}`,
      params: { id },
      cookies: session.cookies,
    });
    return { status: result.status };
  });
}
