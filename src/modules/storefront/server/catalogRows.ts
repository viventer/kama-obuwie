import "server-only";

import { FieldPath } from "firebase-admin/firestore";
import type { LegacyProductWithId } from "@/modules/catalog/legacy-schemas";
import type { ProductWithId } from "@/modules/catalog/schemas";
import type { OfferWithId } from "@/modules/offers/schemas";
import { adminDB } from "@/server/firebase";
import { getDocumentsFromAdminDB } from "@/server/firestore";
import {
  type ListingJoinContext,
  transformLegacyOfferToListingJoinContext,
  transformProductToListingJoinContext,
} from "./listingJoins";

/** Firestore `in` supports at most 30 values. */
const IN_LIMIT = 30;
/** Queries by document id and by legacy product id take fewer values per query. */
const SMALL_IN_LIMIT = 10;

export const toUniqueNonEmptyStrings = (values: string[]): string[] =>
  Array.from(
    new Set(values.filter((id) => typeof id === "string" && id.trim())),
  );

const chunkArray = <T>(values: T[], chunkSize: number): T[][] => {
  const chunks: T[][] = [];
  for (let i = 0; i < values.length; i += chunkSize) {
    chunks.push(values.slice(i, i + chunkSize));
  }
  return chunks;
};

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

  if (limit === undefined) {
    const batches = await Promise.all(
      chunkArray(categoryIds, IN_LIMIT).map((chunk) =>
        getDocumentsFromAdminDB<ProductWithId>("products", (ref) =>
          ref.where("categoryId", "in", chunk),
        ),
      ),
    );
    return batches.flat();
  }

  if (limit === 0) return [];

  // One query per category, so that the limit counts per category.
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

const getOffersByDocumentIds = async (
  offerIds: string[],
): Promise<OfferWithId[]> => {
  const snapshots = await Promise.all(
    chunkArray(toUniqueNonEmptyStrings(offerIds), SMALL_IN_LIMIT).map((batch) =>
      adminDB
        .collection("offers")
        .where(FieldPath.documentId(), "in", batch)
        .get(),
    ),
  );
  return snapshots.flatMap((snap) =>
    snap.docs.map(
      (doc) =>
        ({
          id: doc.id,
          ...(doc.data() as Omit<OfferWithId, "id">),
        }) as OfferWithId,
    ),
  );
};

const getLegacyOffersByLegacyProductIds = async (
  legacyProductIds: string[],
): Promise<OfferWithId[]> => {
  const snapshots = await Promise.all(
    chunkArray(toUniqueNonEmptyStrings(legacyProductIds), SMALL_IN_LIMIT).map(
      (batch) =>
        adminDB
          .collection("offers")
          .where("legacyProductId", "in", batch)
          .get(),
    ),
  );
  return snapshots.flatMap((snap) =>
    snap.docs.map(
      (doc) =>
        ({
          id: doc.id,
          ...(doc.data() as Omit<OfferWithId, "id">),
        }) as OfferWithId,
    ),
  );
};

/**
 * What the shop shows for these categories: a row for every color variant of a product that has an offer, then a row for
 * every offer of a legacy product (one synced from Allegro, with no product of its own) that has a price. The listing
 * and the search index both read these rows, so a change to what is visible is made here.
 */
export const loadCatalogRows = async (
  categoryIds: string[],
  productsLimit?: number,
): Promise<{
  productRows: ListingJoinContext[];
  legacyRows: ListingJoinContext[];
}> => {
  const products = await getProductsByCategoryIds(categoryIds, productsLimit);
  const offers = await getOffersByDocumentIds(
    products.flatMap((product) => Object.values(product.offersIds ?? {})),
  );
  const offerById = new Map(offers.map((offer) => [offer.id, offer]));

  const legacyProducts = (
    await Promise.all(
      chunkArray(categoryIds, SMALL_IN_LIMIT).map((chunk) =>
        getDocumentsFromAdminDB<LegacyProductWithId>("legacyProducts", (ref) =>
          ref.where("categoryId", "in", chunk),
        ),
      ),
    )
  ).flat();
  const legacyById = new Map(
    legacyProducts.map((legacy) => [legacy.id, legacy] as const),
  );
  const legacyOffers = (
    await getLegacyOffersByLegacyProductIds([...legacyById.keys()])
  ).filter((offer) => !offer.productId && offer.legacyProductId);

  const productRows: ListingJoinContext[] = [];
  for (const product of products) {
    if (!product.categoryId) continue;
    productRows.push(
      ...(await transformProductToListingJoinContext(product, offerById)),
    );
  }

  const legacyRows: ListingJoinContext[] = [];
  for (const offer of legacyOffers) {
    const legacy = legacyById.get(offer.legacyProductId ?? "");
    if (!legacy?.categoryId) continue;
    const row = transformLegacyOfferToListingJoinContext(offer, legacy);
    if (row) legacyRows.push(row);
  }

  return { productRows, legacyRows };
};
