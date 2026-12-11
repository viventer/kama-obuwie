import "server-only";

import type { LegacyProductWithId } from "@/modules/catalog/legacy-schemas";
import type {
  ProductListingData,
  ProductWithId,
} from "@/modules/catalog/schemas";
import type { OfferWithId } from "@/modules/offers/schemas";
import { adminDB } from "@/server/firebase";
import { getDocumentsFromAdminDB } from "@/server/firestore";
import {
  buildProductsByCategoryId,
  chunkArray,
  collectOfferIdsFromProducts,
  getLegacyOffersByLegacyProductIds,
  getLegacyProductsByCategoryIds,
  getOffersByDocumentIds,
  groupLegacyOffersByCategoryId,
  toUniqueNonEmptyStrings,
  transformLegacyOfferToListingData,
  transformProductToProductListingData,
} from "./listingJoins";

/** Firestore `in` supports at most 30 values. */
const FIRESTORE_IN_LIMIT = 30;

const normalizeLimit = (value: number | undefined): number | undefined => {
  if (typeof value !== "number" || !Number.isFinite(value)) return undefined;
  const normalized = Math.floor(value);
  if (normalized <= 0) return 0;
  return normalized;
};

const getProductsByCategoryIds = async (
  categoryIds: string[],
  productsLimit?: number,
): Promise<ProductWithId[]> => {
  const limit = normalizeLimit(productsLimit);

  // Bez limitu: chunkowane zapytania "in" (max 30 wartości).
  if (limit === undefined) {
    const chunks = chunkArray(categoryIds, FIRESTORE_IN_LIMIT);
    const batches = await Promise.all(
      chunks.map(
        (chunk) =>
          getDocumentsFromAdminDB<ProductWithId>("products", (ref) =>
            ref.where("categoryId", "in", chunk),
          ) ?? [],
      ),
    );
    return batches.flat().filter(Boolean) as ProductWithId[];
  }

  // Limit = 0: nie pobieramy nic.
  if (limit === 0) {
    return [];
  }

  // Z limitem: osobne zapytanie per kategoria, żeby limit działał "per category".
  const snapshots = await Promise.all(
    categoryIds.map((categoryId) =>
      adminDB
        .collection("products")
        .where("categoryId", "==", categoryId)
        .limit(limit)
        .get(),
    ),
  );

  return snapshots.flatMap((snap) =>
    snap.docs.map(
      (doc) =>
        ({
          id: doc.id,
          ...(doc.data() as Omit<ProductWithId, "id">),
        }) as ProductWithId,
    ),
  );
};

export const getProductsListingData = async (
  categoryIds: string[],
  productsLimit?: number,
): Promise<Record<string, ProductListingData[]>> => {
  const uniqueCategoryIds = toUniqueNonEmptyStrings(categoryIds);

  if (uniqueCategoryIds.length === 0) {
    return {};
  }

  const productsArray = await getProductsByCategoryIds(
    uniqueCategoryIds,
    productsLimit,
  );

  const productsByCategoryId = buildProductsByCategoryId(productsArray);
  const neededOfferIds = collectOfferIdsFromProducts(productsArray);
  const offers = await getOffersByDocumentIds(neededOfferIds);
  const offerById = new Map<string, OfferWithId>(offers.map((o) => [o.id, o]));

  const products: Record<string, ProductListingData[]> = {};

  const legacyProductsAll =
    await getLegacyProductsByCategoryIds(uniqueCategoryIds);
  const legacyById = new Map<string, LegacyProductWithId>(
    legacyProductsAll.map((legacy) => [legacy.id, legacy]),
  );

  const legacyOffersAll = await getLegacyOffersByLegacyProductIds(
    Array.from(legacyById.keys()),
  );
  const legacyOffers = legacyOffersAll.filter(
    (offer) => !offer.productId && offer.legacyProductId,
  );
  const legacyOffersByCategoryId = groupLegacyOffersByCategoryId(
    legacyOffers,
    legacyById,
  );

  for (const categoryId of uniqueCategoryIds) {
    const categoryProducts = productsByCategoryId[categoryId] || [];

    const productsListingData: ProductListingData[] = [];
    for (const product of categoryProducts) {
      const productListingDataArray =
        await transformProductToProductListingData(product, offerById);
      // Dodajemy wszystkie warianty kolorystyczne do listy
      productsListingData.push(...productListingDataArray);
    }

    // Legacy: oferty bez produktu, ale z legacyProductId (żeby były widoczne w sklepie)
    const legacyOffersListingData: ProductListingData[] = [];

    const legacyOffersForCategory = legacyOffersByCategoryId[categoryId] || [];
    for (const offer of legacyOffersForCategory) {
      const legacyProductId = offer.legacyProductId;
      if (!legacyProductId) continue;

      const legacy = legacyById.get(legacyProductId) || null;
      const listing = transformLegacyOfferToListingData(offer, legacy);
      if (!listing) continue;
      legacyOffersListingData.push(listing);
    }

    productsListingData.push(...legacyOffersListingData);

    if (productsListingData.length === 0) {
      continue;
    }

    products[categoryId] = productsListingData;
  }

  return products;
};
