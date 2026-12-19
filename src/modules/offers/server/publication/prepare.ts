import "server-only";

import { type DocumentReference, FieldValue } from "firebase-admin/firestore";
import { getColorVariantName } from "@/modules/catalog/colorVariants";
import type { ProductWithId } from "@/modules/catalog/schemas";
import { getSizingTable } from "@/modules/catalog/server/queries";
import { generateUniqueSKU } from "@/modules/catalog/server/service";
import { buildInitialPriceHistory } from "@/modules/offers/prices";
import {
  findPublicationProblems,
  type PublicationData,
} from "@/modules/offers/publicationProblems";
import type {
  Offer,
  OfferWithId,
  PostOfferFormValues,
} from "@/modules/offers/schemas";
import { buildSignature } from "@/modules/offers/signature";
import { type Actor, authorize } from "@/server/auth/permissions";
import { getActiveItems } from "@/server/background-actions/service";
import { AppError } from "@/server/errors";
import { adminDB } from "@/server/firebase";
import { checkOffer } from "../store";
import {
  hasAllegroOffers,
  onlyColors,
  PUBLICATION_TYPE,
  parseItemKey,
  pickColorOffers,
} from "./model";

/** The values of a publication, with the stock of every color apart, by color variant name and then by size. */
export type ModelOfferValues = Omit<PostOfferFormValues, "availability"> & {
  availability: Record<string, PostOfferFormValues["availability"]>;
};

/** Our offer and SKU of every color, by color variant name. */
export type ModelOfferIds = Record<string, { offerId: string; SKU: string }>;

/** `isKept`: the saved offer of this color won over the values of the form. */
export type PreparedOffers = Record<
  string,
  ModelOfferIds[string] & { isKept: boolean }
>;

/**
 * Saves one `offers` document per color of the product, with the stock of that color, before the first call to
 * Allegro. It creates nothing on Allegro and changes nothing in the product. Refuses before the first write when
 * `findPublicationProblems` finds anything.
 *
 * Repeating it gives the same documents (K35). Each color keeps the offer and the SKU it already has, or gets those of
 * `ids`, or new ones once. The SKU and the signature are `external.id`: a new one of either would hide an offer that
 * Allegro already has. So a saved signature stays even when the brand or the code was corrected: an earlier try may
 * have made an offer without an answer, and no saved state proves that it did not.
 *
 * A color that may already be selling is kept as it is, with its stock, prices and title: it is in the shop, has an
 * Allegro offer, or a size of it is being published or waits for a check. The form may be old, and its stock would
 * bring back sold pairs. Such a color is changed on the screens that edit an offer. Every other color gets the values.
 *
 * Two calls at once, also without `ids`, give the same documents and SKUs: both write the product (an empty change), so
 * one of them waits and then reads what the other one saved.
 *
 * `colors` (variant names) leaves the other colors of the product alone: a new color of a model that is in the shop.
 *
 * Merchant Center is on for a color when its offer has `merchantCenterData`. With `addToMerchantCenter: false` the
 * field is absent, also after an earlier try that had it.
 */
export async function prepareModelOffers(
  actor: Actor,
  input: {
    productId: string;
    values: ModelOfferValues;
    ids?: ModelOfferIds;
    colors?: string[];
  },
): Promise<PreparedOffers> {
  authorize(actor, "panel.access");
  const { productId, values, ids, colors } = input;
  // The transaction may run again: a color gets one new SKU.
  const newSKUs = new Map<string, string>();

  return adminDB.runTransaction(async (transaction) => {
    const productRef = adminDB.collection("products").doc(productId);
    const productDoc = await transaction.get(productRef);
    if (!productDoc.exists) {
      throw new AppError("NOT_FOUND", "Produkt nie istnieje.");
    }
    const product = onlyColors(
      { ...productDoc.data(), id: productId } as ProductWithId,
      colors,
    );
    const offersOfProduct = (
      await transaction.get(
        adminDB.collection("offers").where("productId", "==", productId),
      )
    ).docs.map((doc) => ({ ...doc.data(), id: doc.id }) as OfferWithId);
    const sizingTable = product.sizingTableId
      ? await getSizingTable(actor, product.sizingTableId)
      : null;
    const activeOffers = new Set(
      Object.keys(await getActiveItems(PUBLICATION_TYPE))
        .map(parseItemKey)
        .filter(({ size }) => size !== null)
        .map(({ offerId }) => offerId),
    );

    const saved = pickColorOffers(product, offersOfProduct);
    const kept = new Map(
      [...saved].filter(
        ([name, offer]) =>
          product.offersIds?.[name] === offer.id ||
          hasAllegroOffers(offer) ||
          activeOffers.has(offer.id),
      ),
    );
    requireNoProblems({
      product,
      sizingTable,
      availability: { ...values.availability, ...mapOf(kept, "availability") },
      title: { ...values.title, ...mapOf(kept, "title") },
      saleTerms: values,
    });

    // Empty offers without a color yet, left by the removed "Wystaw ofertę". There may be more of them than needed.
    const drafts = offersOfProduct
      .filter((offer) => !offer.colorVariantName && !hasAllegroOffers(offer))
      .sort((a, b) => (a.id < b.id ? -1 : 1));
    const sizes = (sizingTable?.insoleLengths ?? []).map(({ size }) => size);
    const prepared: PreparedOffers = {};
    const writes: { ref: DocumentReference; data: Offer; isNew: boolean }[] =
      [];
    for (const name of (product.colorVariants ?? []).map(getColorVariantName)) {
      const keptOffer = kept.get(name);
      if (keptOffer) {
        const { id, SKU } = keptOffer;
        if (!SKU) {
          throw new AppError("CONFLICT", `Oferta koloru ${name} nie ma SKU.`);
        }
        prepared[name] = { offerId: id, SKU, isKept: true };
        continue;
      }
      const given = ids?.[name];
      const existing = saved.get(name) ?? (given ? undefined : drafts.shift());
      const SKU =
        existing?.SKU ??
        given?.SKU ??
        newSKUs.get(name) ??
        (await generateUniqueSKU());
      newSKUs.set(name, SKU);

      const offers = adminDB.collection("offers");
      const id = existing?.id ?? given?.offerId ?? offers.doc().id;
      prepared[name] = { offerId: id, SKU, isKept: false };
      writes.push({
        ref: offers.doc(id),
        data: {
          ...buildOffer(product, name, SKU, sizes, values),
          signature: existing?.signature || buildSignature(product, name),
        },
        isNew: !existing,
      });
    }

    for (const { ref, data, isNew } of writes) {
      const checked = checkOffer(data);
      // The bundles (F6) and the highlights (F7) tell a new model by `createdAt`.
      if (isNew)
        transaction.create(ref, {
          ...checked,
          id: ref.id,
          createdAt: new Date().toISOString(),
        });
      else transaction.update(ref, { ...checked, ...deletedFields(data) });
    }
    transaction.set(productRef, {}, { merge: true });
    return prepared;
  });
}

/** Refuses with every problem at once. The form shows the same list. */
export function requireNoProblems(data: PublicationData): void {
  const problems = findPublicationProblems(data);
  if (problems.length === 0) return;
  throw new AppError("INVALID", problems.map((p) => p.message).join(" "));
}

/**
 * The whole offer of a color that nobody has seen yet, so also its price history starts again: the price of a failed
 * try must not become "the lowest price of 30 days".
 */
function buildOffer(
  product: ProductWithId,
  name: string,
  SKU: string,
  sizes: string[],
  values: ModelOfferValues,
): Omit<Offer, "signature"> {
  const { sellingPrices, addToMerchantCenter } = values;
  const title = values.title[name];
  return {
    title,
    productId: product.id,
    colorVariantName: name,
    thumbnail: product.editedPhotos?.find(
      (photo) => photo.colorVariantName === name,
    )?.filePath,
    SKU,
    sellingPrices,
    initialSellingPrices: sellingPrices,
    priceHistory: buildInitialPriceHistory(sellingPrices),
    allegroIndividualPrices: undefined,
    shippingRates: values.shippingRates,
    returnPolicy: values.returnPolicy,
    warranty: values.warranty,
    impliedWarranty: values.impliedWarranty,
    availability: Object.fromEntries(
      sizes.map((size) => [
        size,
        { value: String(Number(values.availability[name][size].value)) },
      ]),
    ),
    EAN: values.EAN?.[name] ?? {},
    merchantCenterData: addToMerchantCenter
      ? { title: values.merchantCenterTitle?.[name]?.trim() ?? title }
      : undefined,
  };
}

/** A field without a value is removed from a document that an earlier try saved. */
const deletedFields = (data: Offer) =>
  Object.fromEntries(
    Object.entries(data)
      .filter(([, value]) => value === undefined)
      .map(([field]) => [field, FieldValue.delete()]),
  );

const mapOf = <K extends keyof OfferWithId>(
  offers: Map<string, OfferWithId>,
  field: K,
): Record<string, OfferWithId[K]> =>
  Object.fromEntries([...offers].map(([name, offer]) => [name, offer[field]]));
