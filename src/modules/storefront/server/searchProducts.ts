import "server-only";

import type { RootCategory } from "@/modules/catalog/schemas";
import {
  type SearchHitsByRoot,
  SearchProductsInputSchema,
  type SearchProductsResult,
} from "../schemas";
import { getSearchBundle } from "../search/indexCache";
import {
  extractSearchIntent,
  type RankedSearchHit,
  rerankSearchResults,
} from "../search/ranking";
import { expandQueryWithSynonyms } from "../search/synonyms";
import { isShoeRootCategory, SHOE_ROOT_CATEGORIES } from "../search/types";

export const searchProducts = async (input: {
  query: string;
  rootCategory?: RootCategory;
  limit?: number;
  groupByRoot?: boolean;
}): Promise<SearchProductsResult> => {
  const parsed = SearchProductsInputSchema.safeParse(input);
  if (!parsed.success) {
    return { results: [], query: input.query || "", expandedQuery: "" };
  }

  const { query, rootCategory, limit = 100, groupByRoot } = parsed.data;

  // Defensive: Next may pass still-encoded query strings in edge cases
  let decodedQuery = query;
  try {
    if (/%[0-9A-Fa-f]{2}/.test(query)) {
      decodedQuery = decodeURIComponent(query);
    }
  } catch {
    decodedQuery = query;
  }

  const expandedQuery = expandQueryWithSynonyms(decodedQuery);

  const { index, docsById, lexicon } = await getSearchBundle();
  const intent = extractSearchIntent(decodedQuery, lexicon);

  const rawHits = index.search(expandedQuery, {
    combineWith: "OR",
    // 0.25 bridges Polish stem mismatches like czolenk/czolenek (edit distance 1)
    fuzzy: 0.25,
    prefix: true,
    boost: {
      title: 3,
      categoryName: 3,
      categoryDisplayName: 2.5,
      tags: 2.5,
      brand: 2,
      colorText: 2,
      paramsText: 1.5,
      features: 1,
    },
  });

  // MiniSearch result.id is overwritten when "id" is also a storeField
  // (product id). Prefer stored docId; fall back to idField value.
  let ranked = rerankSearchResults(
    rawHits.map((h) => {
      const storedDocId =
        "docId" in h && h.docId != null ? String(h.docId) : undefined;
      return {
        docId: storedDocId ?? String(h.id),
        score: h.score,
      };
    }),
    docsById,
    intent,
  );

  const byRootCategory: SearchHitsByRoot | undefined = groupByRoot
    ? (Object.fromEntries(
        SHOE_ROOT_CATEGORIES.map((root) => [
          root,
          ranked.filter((doc) => doc.rootCategory === root).slice(0, limit),
        ]),
      ) as SearchHitsByRoot)
    : undefined;

  if (rootCategory && isShoeRootCategory(rootCategory)) {
    ranked = ranked.filter((doc) => doc.rootCategory === rootCategory);
  }

  return {
    results: ranked.slice(0, limit),
    query: decodedQuery,
    expandedQuery,
    ...(byRootCategory ? { byRootCategory } : {}),
  };
};
