import { getDocumentFromAdminDB, getDocumentsFromAdminDB } from "@/firebase/getters";
import type { Offer, OfferWithId } from "@/firebase/schemas/offersSchemas";
import { updateOfferInDB } from "@/server-actions/allegro/sync/syncOffersHelpers";
import { asRole } from "../support/session";

export type StoredOffer = {
  id: string;
  productId: string | null;
  allegroOffersIds?: Offer["allegroOffersIds"];
  sellingPrices: Offer["sellingPrices"];
};

/** Zapis AL1 ze ścieżki synchronizacji ofert (`updateOfferInDB`). */
export async function saveAl1OfferSize(
  offerId: string,
  update: { allegroId: string; size: string; SKU?: string; availability?: string },
): Promise<void> {
  await asRole("ADMIN", async () => {
    const { data } = await getDocumentFromAdminDB<OfferWithId>("offers", offerId);
    if (!data) throw new Error(`Oferta ${offerId} nie istnieje przed zapisem AL1`);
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

/** Oferty, których `productId` wskazuje na dany produkt (odczyt panelu ofert). */
export async function offersForProduct(productId: string): Promise<StoredOffer[]> {
  const rows = await getDocumentsFromAdminDB<Offer>("offers", (ref) => ref.where("productId", "==", productId));
  if (!rows) return [];
  return rows.map((row) => ({
    id: row.id,
    productId: row.productId,
    allegroOffersIds: row.allegroOffersIds,
    sellingPrices: row.sellingPrices,
  }));
}
