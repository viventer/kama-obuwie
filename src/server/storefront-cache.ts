import "server-only";

import { revalidatePath } from "next/cache";
import { redis } from "./redis";

/** Redis keys of the search index. Only the storefront reads them. */
export const SEARCH_INDEX_KEYS = {
  index: "search:minisearch:v5",
  docs: "search:docs:v5",
  version: "search:version",
} as const;

/**
 * Grows with every invalidation. It lives in Redis, so every instance of the app learns that its copy of the index is
 * stale. Returns null when Redis does not answer.
 */
export async function getSearchIndexVersion(): Promise<number | null> {
  try {
    return Number((await redis.get(SEARCH_INDEX_KEYS.version)) ?? 0);
  } catch (error) {
    console.error("Failed to read the search index version:", error);
    return null;
  }
}

/** Call after a write that changes what the shop search can find. */
export async function invalidateSearchIndex(): Promise<void> {
  try {
    await redis.incr(SEARCH_INDEX_KEYS.version);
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
