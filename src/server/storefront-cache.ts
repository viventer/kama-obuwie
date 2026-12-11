import "server-only";

import { revalidatePath } from "next/cache";
import { redis } from "./redis";

/** Redis keys of the search index. Only the storefront reads them. */
export const SEARCH_INDEX_KEYS = {
  index: "search:minisearch:v5",
  docs: "search:docs:v5",
} as const;

let searchIndexVersion = 0;

/** Grows with every invalidation, so the in-memory copy of the index knows it is stale. */
export function getSearchIndexVersion(): number {
  return searchIndexVersion;
}

/** Call after a write that changes what the shop search can find. */
export async function invalidateSearchIndex(): Promise<void> {
  searchIndexVersion += 1;
  try {
    await Promise.all([
      redis.del(SEARCH_INDEX_KEYS.index),
      redis.del(SEARCH_INDEX_KEYS.docs),
    ]);
  } catch (error) {
    console.error("Failed to invalidate search index cache:", error);
  }
}

/** Home page and the listings are static pages: call after offers or their prices change in bulk. */
export function revalidateStorefrontListings(): void {
  revalidatePath("/", "page");
  revalidatePath("/listing", "page");
  revalidatePath("/listing/[categoryId]", "page");
}

/** Call after the availability or the data of one product changed. `id` is a product or a legacy offer id. */
export function revalidateProductPage(id: string): void {
  revalidatePath(`/product/${id}`);
}
