import "server-only";

import type { PostOfferFormValues } from "@/modules/offers/schemas";
import type { Actor } from "@/server/auth/permissions";

/** The form "Wystaw ofertę" with the stock of every color apart, by color variant name and then by size. */
export type ModelOfferValues = Omit<PostOfferFormValues, "availability"> & {
  availability: Record<string, PostOfferFormValues["availability"]>;
};

/** Our offer and SKU of every color, by color variant name. */
export type ModelOfferIds = Record<string, { offerId: string; SKU: string }>;

/**
 * Saves one `offers` document per color of the product, with the stock of that color, before the first call to
 * Allegro. It creates nothing on Allegro and does not touch the product.
 *
 * Repeating it gives the same documents (K35). `ids` come from the caller, or each color keeps the offer and the SKU
 * it already has, or gets new ones once. The SKU is a part of `external.id`: a new one would hide an offer that
 * Allegro already has. A color with `allegroOffersIds` is never replaced by a new document.
 *
 * Two calls at once without `ids` also give the same documents and SKUs: the choice of the ids and the SKUs is atomic
 * per `productId` (e.g. one transaction that reads and writes the product's offers under a document both calls touch).
 * A query for existing offers followed by separate writes is not enough.
 *
 * Merchant Center is on for a color when its offer has `merchantCenterData`. With `addToMerchantCenter: false` the
 * field has to be absent, also after an earlier try that had it.
 */
export async function prepareModelOffers(
  _actor: Actor,
  _input: {
    productId: string;
    values: ModelOfferValues;
    ids?: ModelOfferIds;
  },
): Promise<ModelOfferIds> {
  throw new Error("prepareModelOffers is not implemented");
}
