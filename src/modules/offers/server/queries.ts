import "server-only";

import { AllegroError } from "@/integrations/allegro/client";
import { type Actor, authorize } from "@/server/auth/permissions";
import { AppError, logError } from "@/server/errors";
import {
  getDocumentFromAdminDB,
  getDocumentsFromAdminDB,
} from "@/server/firestore";
import {
  ALLEGRO_SYNC_KEY,
  type AllegroSyncResults,
  getSyncJobState,
  parseSyncJobResults,
} from "@/server/jobs/syncJobState";
import { readDocument } from "@/server/read-document";
import {
  type OfferOption,
  type OfferOptions,
  OfferSchema,
  type OfferWithId,
  type PublicOffer,
} from "../schemas";
import { getOfferOptions } from "./allegro/offerOptions";
import { getResponsibleProducers } from "./allegro/responsibleProducers";

export { getAllegroOffer } from "./allegro/offers";

export async function getOffer(
  actor: Actor,
  id: string,
): Promise<OfferWithId | null> {
  authorize(actor, "panel.access");
  return readOffer(id);
}

/** All offers, without any order. */
export async function getOffers(actor: Actor): Promise<OfferWithId[]> {
  authorize(actor, "panel.access");
  return getDocumentsFromAdminDB<OfferWithId>("offers");
}

/** Offers synced from Allegro, which have no product. Only they can be connected as variants. */
export async function getLegacyOffers(actor: Actor): Promise<OfferWithId[]> {
  authorize(actor, "panel.access");
  return getDocumentsFromAdminDB<OfferWithId>("offers", (ref) =>
    ref.where("legacyProductId", ">", ""),
  );
}

/** What the shop and the cart need to refresh: stock and prices. Public, so it returns nothing else. */
export async function getPublicOffer(id: string): Promise<PublicOffer | null> {
  const { data } = await getDocumentFromAdminDB<OfferWithId>("offers", id);
  if (!data) return null;
  const { SKU, signature, availability, sellingPrices } = data;
  return { id: data.id, SKU, signature, availability, sellingPrices };
}

/** For the services of this module: the caller authorizes. */
export async function readOffer(id: string): Promise<OfferWithId | null> {
  return readDocument<OfferWithId>("offers", id, OfferSchema.partial());
}

export async function requireOffer(id: string): Promise<OfferWithId> {
  const offer = await readOffer(id);
  if (!offer) throw new AppError("NOT_FOUND", "Oferta nie istnieje.");
  return offer;
}

/** Price lists and after-sales conditions for the offer forms. Throws when the Allegro account is not connected. */
export async function getAllegroOfferOptions(
  actor: Actor,
): Promise<OfferOptions> {
  authorize(actor, "panel.access");
  return getOfferOptions();
}

/** Empty when Allegro refuses the request. Throws when the Allegro account is not connected. */
export async function getAllegroResponsibleProducers(
  actor: Actor,
): Promise<OfferOption[]> {
  authorize(actor, "panel.access");
  try {
    const producers = await getResponsibleProducers();
    return producers.map(({ id, name }) => ({ id, name }));
  } catch (error) {
    if (!(error instanceof AllegroError)) throw error;
    logError("offers.responsibleProducers", error);
    return [];
  }
}

export async function getAllegroSyncStatus(actor: Actor) {
  authorize(actor, "panel.access");
  const { status, started, completed, queued, error, results } =
    await getSyncJobState(ALLEGRO_SYNC_KEY);
  return {
    status: status || "idle",
    started,
    completed,
    queued,
    error,
    results: parseSyncJobResults<AllegroSyncResults>(results),
  };
}
