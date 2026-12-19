import "server-only";

import { allegroRequest } from "@/integrations/allegro/client";
import type {
  AllegroOffer,
  AllegroOfferFromListing,
} from "@/modules/offers/schemas";

// Offer calls of the Allegro API. No access check here: the calling service authorizes.

const PATH = "/sale/product-offers";

export type AllegroOfferPatch = Partial<AllegroOffer> & {
  publication?: { status: "ACTIVE" | "ENDED" };
};

export async function getAllegroOffer(
  id: string,
  signal?: AbortSignal,
): Promise<AllegroOffer & { publication?: { status: string } }> {
  return allegroRequest({
    path: `${PATH}/${id}`,
    errorMessage: "Błąd podczas pobierania oferty z Allegro",
    signal,
  });
}

export async function patchAllegroOffer(
  id: string,
  patch: AllegroOfferPatch,
  signal?: AbortSignal,
): Promise<void> {
  await allegroRequest({
    method: "PATCH",
    path: `${PATH}/${id}`,
    body: patch,
    errorMessage: "Błąd podczas edytowania oferty Allegro",
    signal,
  });
}

/**
 * The id of the offer with exactly this `external.id` that is not ended, or null. An `external.id` holds our SKU and size, so
 * there should be one. When an old mistake left more, they are all logged and the one on sale wins, then the first on
 * the list: the caller needs one to connect, and a person has to end the others.
 *
 * The list follows a creation by about a second, so null right after a request without an answer proves nothing. The
 * stock on it can be 0 for a moment too, so it is not returned.
 */
export async function findAllegroOfferByExternalId(
  externalId: string,
  signal?: AbortSignal,
): Promise<string | null> {
  const { offers } = await allegroRequest<{
    offers: Pick<AllegroOfferFromListing, "id" | "external" | "publication">[];
  }>({
    path: "/sale/offers",
    query: { "external.id": externalId, limit: 100 },
    errorMessage: "Błąd podczas szukania oferty na Allegro",
    signal,
  });
  const found = offers.filter(
    ({ external, publication }) =>
      external?.id === externalId && publication.status !== "ENDED",
  );
  if (found.length > 1) {
    console.warn(
      `Several Allegro offers with one external.id: ${found.map(({ id }) => id).join(", ")}`,
    );
  }
  const offer =
    found.find(({ publication }) => publication.status === "ACTIVE") ??
    found[0];
  return offer?.id ?? null;
}

export async function createAllegroOffer(
  offer: AllegroOffer,
  signal?: AbortSignal,
): Promise<string> {
  const { id } = await allegroRequest<{ id: string }>({
    method: "POST",
    path: PATH,
    body: offer,
    errorMessage: "Błąd podczas tworzenia oferty na Allegro",
    signal,
  });
  return id;
}
