import { GET as searchRoute } from "@/app/api/store/search/route";
import { invalidateSearchIndexCache } from "@/lib/search/indexCache";
import type { SearchProductsResult } from "@/server-actions/store/searchProducts";
import { callRoute } from "../support/route";

export type StoreSearchHit = {
  id: string;
  title: string;
  score: number;
  rootCategory?: string;
  isActive: boolean;
};

/**
 * `GET /api/store/search`. Indeks jest budowany z Firestore; seed omija zapis aplikacji,
 * więc sterownik unieważnia cache zanim sklep odczyta wyniki.
 */
export async function searchStore(query: string, options: { plec?: string } = {}): Promise<StoreSearchHit[]> {
  await invalidateSearchIndexCache();
  const params = new URLSearchParams({ q: query });
  if (options.plec) params.set("plec", options.plec);
  const result = await callRoute(searchRoute, {
    method: "GET",
    path: `/api/store/search?${params.toString()}`,
  });
  if (result.status !== 200) {
    throw new Error(`GET /api/store/search zwrócił ${result.status}: ${await result.text()}`);
  }
  const body = (await result.json()) as SearchProductsResult;
  return body.results.map((hit) => ({
    id: hit.id,
    title: hit.title,
    score: hit.score,
    rootCategory: hit.rootCategory,
    isActive: hit.isActive,
  }));
}
