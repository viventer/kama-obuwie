import "server-only";

import { allegroRequest } from "@/integrations/allegro/client";
import type { AllegroOffer } from "@/modules/offers/schemas";

// Offer calls of the Allegro API. No access check here: the calling service authorizes.

const PATH = "/sale/product-offers";

export type AllegroOfferPatch = Partial<AllegroOffer> & {
  publication?: { status: "ACTIVE" | "ENDED" };
};

export async function getAllegroOffer(id: string): Promise<AllegroOffer> {
  return allegroRequest<AllegroOffer>({
    path: `${PATH}/${id}`,
    errorMessage: "Błąd podczas pobierania oferty z Allegro",
  });
}

export async function patchAllegroOffer(
  id: string,
  patch: AllegroOfferPatch,
): Promise<void> {
  await allegroRequest({
    method: "PATCH",
    path: `${PATH}/${id}`,
    body: patch,
    errorMessage: "Błąd podczas edytowania oferty Allegro",
  });
}

export async function createAllegroOffer(offer: AllegroOffer): Promise<string> {
  const { id } = await allegroRequest<{ id: string }>({
    method: "POST",
    path: PATH,
    body: offer,
    errorMessage: "Błąd podczas tworzenia oferty na Allegro",
  });
  return id;
}
