import "server-only";

import { getImageUrl } from "@/lib/image-url";
import {
  getColorVariantName,
  getVariantImages,
} from "@/modules/catalog/colorVariants";
import type { ProductWithId } from "@/modules/catalog/schemas";
import { putOffersInShop } from "@/modules/catalog/server/service";
import type { OfferWithId } from "@/modules/offers/schemas";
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

/** The product as a publication of only some of its colors sees it. */
export const onlyColors = (
  product: ProductWithId,
  names: string[] | undefined,
): ProductWithId =>
  names
    ? {
        ...product,
        colorVariants: product.colorVariants?.filter((color) =>
          names.includes(getColorVariantName(color)),
        ),
      }
    : product;

/**
 * Puts the model in the shop with all its prepared colors, or only with `colors`: another new color of a model in the
 * shop can wait for its own publication. Called after every created or found Allegro offer, because
 * an attempt may have ended between the saved id and this write. Only the first call changes the product. No access
 * check: it runs in a background action, and the calling service authorizes.
 *
 * `offerId` is the color that was just published. "Popraw" may have replaced its photos after the offer was saved, and
 * the old photo is deleted from the storage, so the thumbnail is copied again. The signature never is: it is a part of
 * `external.id`.
 */
export async function publishModel(
  { productId, colors }: { productId: string; colors?: string[] },
  offerId?: string,
): Promise<void> {
  const { data } = await getDocumentFromAdminDB<ProductWithId>(
    "products",
    productId,
  );
  if (!data) return;
  const product = onlyColors(data, colors);

  const offersIds: Record<string, string> = {};
  const SKU: Record<string, string> = {};
  let isPublished = product.creationStage === "done";
  const offers = pickColorOffers(product, await readModelOffers(productId));
  for (const [name, offer] of offers) {
    if (!offer.SKU) continue;
    if (offer.id === offerId || product.offersIds?.[name] !== offer.id) {
      await copyThumbnail(product, name, offer);
    }
    if (
      product.offersIds?.[name] !== offer.id ||
      product.SKU?.[name] !== offer.SKU
    ) {
      isPublished = false;
    }
    offersIds[name] = offer.id;
    SKU[name] = offer.SKU;
  }
  if (!isPublished) {
    await putOffersInShop({ kind: "system", name: "qstash" }, productId, {
      offersIds,
      SKU,
    });
  }
  revalidateProductPage(productId);
}

async function copyThumbnail(
  product: ProductWithId,
  name: string,
  offer: OfferWithId,
): Promise<void> {
  const [image] = getVariantImages(product.editedPhotos, name);
  if (!image) return;
  if (offer.thumbnail && getImageUrl(offer.thumbnail) === image) return;
  await patchOffer(offer.id, { thumbnail: image });
}
