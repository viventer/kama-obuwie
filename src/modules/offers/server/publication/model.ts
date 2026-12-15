import "server-only";

import { getImageUrl } from "@/lib/image-url";
import {
  getColorVariantName,
  getVariantImages,
} from "@/modules/catalog/colorVariants";
import type { ProductWithId } from "@/modules/catalog/schemas";
import { updateProduct } from "@/modules/catalog/server/service";
import type { OfferWithId } from "@/modules/offers/schemas";
import { buildSignature } from "@/modules/offers/signature";
import {
  getDocumentFromAdminDB,
  getDocumentsFromAdminDB,
} from "@/server/firestore";
import { revalidateProductPage } from "@/server/storefront-cache";
import { patchOffer } from "../store";

/** `BackgroundOperation.type` of a publication. */
export const PUBLICATION_TYPE = "offers.publish";

/** Items of a publication: the Allegro offer of a size, or the Merchant Center entry of a color. */
const GMC = "gmc";
export const sizeKey = (offerId: string, size: string) => `${offerId}:${size}`;
export const gmcKey = (offerId: string) => `${offerId}:${GMC}`;

/** `size` is null for the Merchant Center entry. */
export function parseItemKey(key: string): {
  offerId: string;
  size: string | null;
} {
  const separator = key.indexOf(":");
  const size = key.slice(separator + 1);
  return { offerId: key.slice(0, separator), size: size === GMC ? null : size };
}

export const hasAllegroOffers = (offer: OfferWithId): boolean =>
  Object.keys(offer.allegroOffersIds?.AL1 ?? {}).length > 0;

export const readModelOffers = (productId: string): Promise<OfferWithId[]> =>
  getDocumentsFromAdminDB<OfferWithId>("offers", (ref) =>
    ref.where("productId", "==", productId),
  );

/**
 * The offer of every color that has one, by color variant name. Old failed tries left several documents of one color,
 * so the same one has to win every time: the one in the shop, then the one on Allegro, then the one with a SKU.
 */
export function pickColorOffers(
  product: Pick<ProductWithId, "colorVariants" | "offersIds">,
  offers: OfferWithId[],
): Map<string, OfferWithId> {
  const picked = new Map<string, OfferWithId>();
  for (const name of (product.colorVariants ?? []).map(getColorVariantName)) {
    const rank = (offer: OfferWithId) => {
      if (product.offersIds?.[name] === offer.id) return 0;
      if (hasAllegroOffers(offer)) return 1;
      return offer.SKU ? 2 : 3;
    };
    const [best] = offers
      .filter((offer) => offer.colorVariantName === name)
      .sort((a, b) => rank(a) - rank(b) || (a.id < b.id ? -1 : 1));
    if (best) picked.set(name, best);
  }
  return picked;
}

/**
 * Puts the model in the shop with all its prepared colors. Called after every created or found Allegro offer, because
 * an attempt may have ended between the saved id and this write. Only the first call changes the product. No access
 * check: it runs in a background action, and the calling service authorizes.
 *
 * `offerId` is the color that was just published. "Popraw" may have replaced its photos or its code after the offer
 * was saved, and the old photo is deleted from the storage, so both are copied again.
 */
export async function publishModel(
  productId: string,
  offerId?: string,
): Promise<void> {
  const { data: product } = await getDocumentFromAdminDB<ProductWithId>(
    "products",
    productId,
  );
  if (!product) return;

  const offersIds = { ...product.offersIds };
  const SKU = { ...product.SKU };
  let isPublished = product.creationStage === "done";
  const offers = pickColorOffers(product, await readModelOffers(productId));
  for (const [name, offer] of offers) {
    if (!offer.SKU) continue;
    if (offer.id === offerId || offersIds[name] !== offer.id) {
      await copyProductData(product, name, offer);
    }
    if (offersIds[name] !== offer.id || SKU[name] !== offer.SKU) {
      isPublished = false;
    }
    offersIds[name] = offer.id;
    SKU[name] = offer.SKU;
  }
  if (!isPublished) {
    await updateProduct({ kind: "system", name: "qstash" }, productId, {
      offersIds,
      SKU,
      creationStage: "done",
    });
  }
  revalidateProductPage(productId);
}

async function copyProductData(
  product: ProductWithId,
  name: string,
  offer: OfferWithId,
): Promise<void> {
  const signature = buildSignature(product, name);
  const [image] = getVariantImages(product.editedPhotos, name);
  const isSame =
    offer.signature === signature &&
    (!image || (offer.thumbnail && getImageUrl(offer.thumbnail) === image));
  if (isSame) return;
  await patchOffer(offer.id, {
    signature,
    ...(image ? { thumbnail: image } : {}),
  });
}
