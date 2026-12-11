import "server-only";

import { allegroRequest } from "@/integrations/allegro/client";
import type { AllegroOfferFromListing } from "@/modules/offers/schemas";

const PAGE_SIZE = 100;

/** All offers of the AL1 account. A failed page ends the list, so the result may be incomplete. */
export async function getAllAllegroOffers(): Promise<
  AllegroOfferFromListing[]
> {
  const all: AllegroOfferFromListing[] = [];
  while (true) {
    try {
      const { offers } = await allegroRequest<{
        offers?: AllegroOfferFromListing[];
      }>({
        path: "/sale/offers",
        query: { limit: PAGE_SIZE, offset: all.length },
        errorMessage: "Błąd podczas pobierania listy ofert z Allegro",
      });
      all.push(...(offers ?? []));
      if (!offers || offers.length < PAGE_SIZE) return all;
    } catch (error) {
      console.error(
        `[SYNC] fetching offers stopped at offset ${all.length}:`,
        error instanceof Error ? error.message : "unknown error",
      );
      return all;
    }
  }
}
