import { GET as publicOffer } from "@/app/api/offers/[id]/route";
import {
  changePricesAction,
  postOfferAction,
  setAvailabilityAction,
} from "@/modules/offers/actions";
import type { Offer, OfferWithId } from "@/modules/offers/schemas";
import { updateOfferInDB } from "@/modules/offers/server/sync/syncOffersHelpers";
import {
  getDocumentFromAdminDB,
  getDocumentsFromAdminDB,
} from "@/server/firestore";
import {
  callRoute,
  type RouteHandler,
  type RouteResult,
} from "../support/route";
import { asRole } from "../support/session";

export type StoredOffer = {
  id: string;
  productId: string | null;
  allegroOffersIds?: Offer["allegroOffersIds"];
  sellingPrices: Offer["sellingPrices"];
};

/** AL1 write from the offer sync path (`updateOfferInDB`). */
export async function saveAl1OfferSize(
  offerId: string,
  update: {
    allegroId: string;
    size: string;
    SKU?: string;
    availability?: string;
  },
): Promise<void> {
  await asRole("ADMIN", async () => {
    const { data } = await getDocumentFromAdminDB<OfferWithId>(
      "offers",
      offerId,
    );
    if (!data)
      throw new Error(`Offer ${offerId} does not exist before the AL1 write`);
    await updateOfferInDB(data, update);
  });
}

export async function readOffer(id: string): Promise<StoredOffer | null> {
  const { data } = await getDocumentFromAdminDB<OfferWithId>("offers", id);
  if (!data) return null;
  return {
    id: data.id,
    productId: data.productId,
    allegroOffersIds: data.allegroOffersIds,
    sellingPrices: data.sellingPrices,
  };
}

/** Offers whose `productId` points at the product. */
export async function offersForProduct(
  productId: string,
): Promise<StoredOffer[]> {
  const rows = await getDocumentsFromAdminDB<Offer>("offers", (ref) =>
    ref.where("productId", "==", productId),
  );
  if (!rows) return [];
  return rows.map((row) => ({
    id: row.id,
    productId: row.productId,
    allegroOffersIds: row.allegroOffersIds,
    sellingPrices: row.sellingPrices,
  }));
}

type Input<T extends (input: never) => unknown> = Parameters<T>[0];

export const setAvailabilityAsVerified = (
  input: Input<typeof setAvailabilityAction>,
) => asRole("VERIFIED", () => setAvailabilityAction(input));

export const changePricesAsAdmin = (input: Input<typeof changePricesAction>) =>
  asRole("ADMIN", () => changePricesAction(input));

export const postOfferAsAdmin = (input: Input<typeof postOfferAction>) =>
  asRole("ADMIN", () => postOfferAction(input));

export async function readStored<T>(
  collection: "offers" | "products",
  id: string,
): Promise<T | null> {
  return (await getDocumentFromAdminDB<T>(collection, id)).data;
}

/** The offer as the shop gets it, without a session. */
export const getPublicOffer = (id: string): Promise<RouteResult> =>
  callRoute(publicOffer as RouteHandler, {
    method: "GET",
    path: `/api/offers/${id}`,
    params: { id },
  });
