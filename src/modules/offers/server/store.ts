import "server-only";

import { FieldPath } from "firebase-admin/firestore";
import { AppError } from "@/server/errors";
import { adminDB } from "@/server/firebase";
import {
  invalidateSearchIndex,
  revalidateProductPage as revalidatePage,
} from "@/server/storefront-cache";
import {
  appendPriceHistoryForChangedChannels,
  buildInitialPriceHistory,
} from "../prices";
import { type Offer, OfferSchema } from "../schemas";

// Offer writes shared by the services of this module. No access check here: the calling service authorizes.

const offers = () => adminDB.collection("offers");

/** Returns the id of the offer with the same SKU when there is one. */
export async function insertOffer(newOffer: Partial<Offer>): Promise<string> {
  const data = checkOffer(newOffer);
  if (data.SKU) {
    const existing = await offers().where("SKU", "==", data.SKU).limit(1).get();
    if (!existing.empty) return existing.docs[0].id;
  }

  const ref = offers().doc();
  const offer: Partial<Offer> = { ...data, id: ref.id };
  if (data.sellingPrices && !data.priceHistory) {
    offer.priceHistory = buildInitialPriceHistory(data.sellingPrices);
  }
  await ref.set(offer);
  await invalidateSearchIndex();
  return ref.id;
}

/** Saves the given fields and records every changed price in `priceHistory`. */
export async function patchOffer(
  id: string,
  patch: Partial<Offer>,
): Promise<void> {
  const data = checkOffer(patch);
  const ref = offers().doc(id);
  const current = (await ref.get()).data() as Offer | undefined;
  if (!current) throw new AppError("NOT_FOUND", "Oferta nie istnieje.");

  const priceHistory = appendPriceHistoryForChangedChannels(
    current,
    data.sellingPrices,
  );
  await ref.update(priceHistory ? { ...data, priceHistory } : data);
  await invalidateSearchIndex();
  revalidateProductPage(id, current.productId);
}

/** Saves the stock of the given sizes only: pairs of the other ones may be sold at this moment. */
export async function patchStock(
  id: string,
  availability: Offer["availability"],
): Promise<void> {
  const data = checkOffer({ availability }).availability ?? {};
  const ref = offers().doc(id);
  const productId = await adminDB.runTransaction(async (transaction) => {
    const doc = await transaction.get(ref);
    if (!doc.exists) throw new AppError("NOT_FOUND", "Oferta nie istnieje.");
    for (const [size, stock] of Object.entries(data))
      transaction.update(ref, new FieldPath("availability", size), stock);
    return (doc.data() as Offer).productId;
  });
  await invalidateSearchIndex();
  revalidateProductPage(id, productId);
}

/** The page of a legacy product lives under the offer id. */
export function revalidateProductPage(
  offerId: string,
  productId: Offer["productId"] | undefined,
): void {
  revalidatePage(productId?.trim() ? productId : offerId);
}

/** The given fields as Firestore takes them. Refuses those that do not fit the schema. */
export function checkOffer(offer: Partial<Offer>): Partial<Offer> {
  const parsed = OfferSchema.partial().safeParse(offer);
  if (!parsed.success) {
    const fields = parsed.error.issues.map((issue) => issue.path.join("."));
    throw new AppError(
      "INVALID",
      `Nieprawidłowe dane oferty: ${[...new Set(fields)].join(", ")}.`,
    );
  }
  // Firestore refuses `undefined`. The stored document keeps fields that the schema does not know.
  return JSON.parse(JSON.stringify(offer)) as Partial<Offer>;
}

/** Sets `connectedOffers` of all the given offers in one write. Offers that do not exist are skipped. */
export async function saveConnections(
  connectedOffers: Map<string, string[]>,
): Promise<void> {
  const docs = await adminDB.getAll(
    ...[...connectedOffers.keys()].map((id) => offers().doc(id)),
  );
  const existing = docs.filter((doc) => doc.exists);

  const batch = adminDB.batch();
  for (const doc of existing) {
    batch.update(doc.ref, { connectedOffers: connectedOffers.get(doc.id) });
  }
  await batch.commit();
  await invalidateSearchIndex();
  for (const doc of existing) {
    revalidateProductPage(doc.id, (doc.data() as Offer).productId);
  }
}
