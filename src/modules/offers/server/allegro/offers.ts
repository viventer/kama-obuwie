import "server-only";

import { allegroRequest } from "@/integrations/allegro/client";
import type { AllegroOffer } from "@/modules/offers/schemas";

// Offer calls of the Allegro API. No access check here: the calling service authorizes.

const PATH = "/sale/product-offers";

export type AllegroOfferPatch = Partial<AllegroOffer> & {
  publication?: { status: "ACTIVE" | "ENDED" };
};

export async function getAllegroOffer(
  id: string,
  signal?: AbortSignal,
): Promise<AllegroOffer> {
  return allegroRequest<AllegroOffer>({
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
