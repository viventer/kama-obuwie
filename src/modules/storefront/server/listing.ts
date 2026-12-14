import "server-only";

import type { ProductListingData } from "@/modules/catalog/schemas";
import { loadCatalogRows, toUniqueNonEmptyStrings } from "./catalogRows";

/** The rows of the shop by category id. A category with no rows is left out. */
export const getProductsListingData = async (
  categoryIds: string[],
  productsLimit?: number,
): Promise<Record<string, ProductListingData[]>> => {
  const uniqueCategoryIds = toUniqueNonEmptyStrings(categoryIds);
  if (uniqueCategoryIds.length === 0) return {};

  const { productRows, legacyRows } = await loadCatalogRows(
    uniqueCategoryIds,
    productsLimit,
  );

  const byCategoryId: Record<string, ProductListingData[]> = {};
  for (const { listing } of [...productRows, ...legacyRows]) {
    if (!listing.categoryId) continue;
    byCategoryId[listing.categoryId] ??= [];
    byCategoryId[listing.categoryId].push(listing);
  }

  const products: Record<string, ProductListingData[]> = {};
  for (const categoryId of uniqueCategoryIds) {
    if (byCategoryId[categoryId])
      products[categoryId] = byCategoryId[categoryId];
  }
  return products;
};
