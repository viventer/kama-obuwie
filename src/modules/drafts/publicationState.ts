import type { DraftPublicationView } from "./types";

/**
 * publishing: the action runs. published: an offer exists. uncertain: nobody knows whether one exists, because an offer
 * waits in "Wymaga sprawdzenia". Null: nothing was made, so the draft can be changed and deleted.
 */
export type PublicationState = "publishing" | "published" | "uncertain";

/** The card locks itself with it, and the services refuse a save and a deletion with `PUBLICATION_REFUSALS`. */
export function publicationState(
  view: DraftPublicationView | null,
): PublicationState | null {
  if (view?.action?.state === "running") return "publishing";
  if (view && view.publishedOffers > 0) return "published";
  // Merchant Center (`{offerId}:gmc`) makes no offer.
  return view?.items.some(
    ({ key, state }) => state === "needs_check" && !key.endsWith(":gmc"),
  )
    ? "uncertain"
    : null;
}

export const PUBLICATION_REFUSALS: Record<PublicationState, string> = {
  publishing:
    "Model jest publikowany, danych nie można teraz zmienić. Żeby je poprawić, zatrzymaj publikację („Zatrzymaj” w wyniku publikacji).",
  published: "Część ofert już działa, więc danych modelu nie można tu zmienić.",
  uncertain:
    "Nie wiadomo, czy oferta powstała. Najpierw rozstrzygnij pozycję „Wymaga sprawdzenia” w wyniku publikacji.",
};
