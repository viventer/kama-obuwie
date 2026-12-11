import "server-only";

import MiniSearch from "minisearch";
import {
  ensureSearchStemmer,
  isSearchStemmerReady,
  processTerm,
} from "@/lib/text";
import { redis } from "@/server/redis";
import {
  getSearchIndexVersion,
  SEARCH_INDEX_KEYS,
} from "@/server/storefront-cache";
import { buildFacetLexicon, buildSearchDocs } from "./buildDocs";
import { SEARCH_FIELDS, SEARCH_STORE_FIELDS } from "./constants";
import { FacetLexicon, SearchDoc } from "./types";

const CACHE_TTL_SECONDS = 24 * 60 * 60; // 24h; product and offer writes invalidate it earlier

type CachedBundle = {
  index: MiniSearch<SearchDoc>;
  docsById: Map<string, SearchDoc>;
  lexicon: FacetLexicon;
  /** Whether the index was built with a working Polish stemmer. */
  stemmed: boolean;
};

let memoryCache: CachedBundle | null = null;
let memoryVersion: number | null = null;

export const createEmptyMiniSearch = (): MiniSearch<SearchDoc> =>
  new MiniSearch<SearchDoc>({
    idField: "docId",
    fields: [...SEARCH_FIELDS],
    storeFields: [...SEARCH_STORE_FIELDS],
    processTerm: (term) => {
      const processed = processTerm(term);
      return processed || null;
    },
  });

const serializeLexicon = (lexicon: FacetLexicon) => ({
  colors: Object.fromEntries(lexicon.colors),
  fastenings: Object.fromEntries(lexicon.fastenings),
  materials: Object.fromEntries(lexicon.materials),
  categories: Object.fromEntries(lexicon.categories),
  features: Object.fromEntries(lexicon.features),
});

const deserializeLexicon = (raw: {
  colors: Record<string, string>;
  fastenings: Record<string, string>;
  materials: Record<string, string>;
  categories: Record<string, string>;
  features: Record<string, string>;
}): FacetLexicon => ({
  colors: new Map(Object.entries(raw.colors || {})),
  fastenings: new Map(Object.entries(raw.fastenings || {})),
  materials: new Map(Object.entries(raw.materials || {})),
  categories: new Map(Object.entries(raw.categories || {})),
  features: new Map(Object.entries(raw.features || {})),
});

const buildBundle = async (): Promise<CachedBundle> => {
  await ensureSearchStemmer();
  const docs = await buildSearchDocs();
  const index = createEmptyMiniSearch();
  if (docs.length > 0) {
    index.addAll(docs);
  } else {
    console.warn("buildSearchDocs returned 0 documents");
  }
  const docsById = new Map(docs.map((d) => [d.docId, d]));
  const lexicon = buildFacetLexicon(docs);
  return { index, docsById, lexicon, stemmed: isSearchStemmerReady() };
};

const persistBundle = async (
  bundle: CachedBundle,
  version: number,
): Promise<void> => {
  if (bundle.docsById.size === 0) return;

  try {
    const docs = Array.from(bundle.docsById.values());
    await Promise.all([
      redis.set(SEARCH_INDEX_KEYS.index, bundle.index.toJSON(), {
        ex: CACHE_TTL_SECONDS,
      }),
      redis.set(
        SEARCH_INDEX_KEYS.docs,
        {
          version,
          docs,
          lexicon: serializeLexicon(bundle.lexicon),
          stemmed: bundle.stemmed,
        },
        { ex: CACHE_TTL_SECONDS },
      ),
    ]);
  } catch (error) {
    console.error("Failed to persist search index to Redis:", error);
  }
};

const loadBundleFromRedis = async (
  version: number,
): Promise<CachedBundle | null> => {
  try {
    await ensureSearchStemmer();
    const [indexJson, docsPayload] = await Promise.all([
      redis.get(SEARCH_INDEX_KEYS.index),
      redis.get(SEARCH_INDEX_KEYS.docs),
    ]);

    if (!indexJson || !docsPayload) return null;

    const parsedDocs =
      typeof docsPayload === "string" ? JSON.parse(docsPayload) : docsPayload;
    const indexData =
      typeof indexJson === "string" ? JSON.parse(indexJson) : indexJson;

    // Built before the last invalidation.
    if (parsedDocs.version !== version) return null;

    const docs = (parsedDocs.docs || []) as SearchDoc[];
    if (docs.length === 0) return null;

    const cachedStemmed = Boolean(parsedDocs.stemmed);
    // Stemmed index + normalize-only queries (or the reverse) → zero hits.
    if (cachedStemmed !== isSearchStemmerReady()) {
      console.warn(
        `Search Redis cache stemmer mismatch (cache=${cachedStemmed}, runtime=${isSearchStemmerReady()}); rebuilding`,
      );
      return null;
    }

    const lexicon = deserializeLexicon(parsedDocs.lexicon);
    const index = MiniSearch.loadJSON<SearchDoc>(JSON.stringify(indexData), {
      idField: "docId",
      fields: [...SEARCH_FIELDS],
      storeFields: [...SEARCH_STORE_FIELDS],
      processTerm: (term) => {
        const processed = processTerm(term);
        return processed || null;
      },
    });

    return {
      index,
      docsById: new Map(docs.map((d) => [d.docId, d])),
      lexicon,
      stemmed: cachedStemmed,
    };
  } catch (error) {
    console.error("Failed to load search index from Redis:", error);
    return null;
  }
};

export const getSearchBundle = async (): Promise<CachedBundle> => {
  await ensureSearchStemmer();
  const version = await getSearchIndexVersion();

  if (
    memoryCache &&
    // Without Redis an old index is better than building it for every search.
    (version === null || memoryVersion === version) &&
    memoryCache.docsById.size > 0 &&
    memoryCache.stemmed === isSearchStemmerReady()
  ) {
    return memoryCache;
  }

  const fromRedis =
    version === null ? null : await loadBundleFromRedis(version);
  if (fromRedis) {
    memoryCache = fromRedis;
    memoryVersion = version;
    return fromRedis;
  }

  const bundle = await buildBundle();
  memoryCache = bundle;
  memoryVersion = version;
  if (version !== null) await persistBundle(bundle, version);
  return bundle;
};

export { invalidateSearchIndex as invalidateSearchIndexCache } from "@/server/storefront-cache";
