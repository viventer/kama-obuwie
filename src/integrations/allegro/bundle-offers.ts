import "server-only";

import { z } from "zod";
import { AllegroError, allegroRequest } from "./client";

// Fresh reads of single offers for shoe bundles (F6). The list of offers does not give the product from the catalogue,
// so it is read offer by offer.

/** Keeps the address well under the usual limits. */
const IDS_PER_REQUEST = 100;
const TIMEOUT_MS = 30_000;

const OffersSchema = z.object({
  totalCount: z.number().int().min(0),
  offers: z.array(
    z.object({
      id: z.string(),
      name: z.string(),
      category: z.object({ id: z.string() }).nullish(),
      stock: z.object({ available: z.number().min(0) }).nullish(),
      publication: z.object({ status: z.string() }),
    }),
  ),
});

export type AllegroOfferState = {
  id: string;
  name: string;
  categoryId: string | null;
  pairs: number;
  /** `ACTIVE`, or another status of Allegro: the offer cannot be put in a bundle. */
  status: string;
};

/**
 * The offers in any status, by id. One that Allegro does not know, e.g. deleted long ago, is missing from the result. An
 * answer with fewer offers than Allegro counted is an error, so a missing offer is never one that only got lost.
 */
export async function fetchOffersById(
  offerIds: string[],
  signal: AbortSignal,
): Promise<Map<string, AllegroOfferState>> {
  const ids = [...new Set(offerIds)];
  const offers = new Map<string, AllegroOfferState>();
  for (let from = 0; from < ids.length; from += IDS_PER_REQUEST) {
    const query = new URLSearchParams(
      ids.slice(from, from + IDS_PER_REQUEST).map((id) => ["offer.id", id]),
    );
    const page = OffersSchema.parse(
      await allegroRequest<unknown>({
        path: `/sale/offers?${query}`,
        query: { limit: IDS_PER_REQUEST },
        errorMessage: "Błąd podczas pobierania ofert",
        timeoutMs: TIMEOUT_MS,
        signal,
      }),
    );
    if (page.offers.length < page.totalCount)
      throw new AllegroError("Allegro zwróciło tylko część ofert", 0);
    for (const { id, name, category, stock, publication } of page.offers)
      offers.set(id, {
        id,
        name,
        categoryId: category?.id ?? null,
        pairs: stock?.available ?? 0,
        status: publication.status,
      });
  }
  return offers;
}

const ProductsSchema = z.object({
  productSet: z
    .array(z.object({ product: z.object({ id: z.string().nullish() }) }))
    .nullish(),
});

/** The products from the catalogue of Allegro that the offer sells. Two offers of one product cannot share a bundle. */
export async function fetchOfferProductIds(
  offerId: string,
  signal: AbortSignal,
): Promise<string[]> {
  const { productSet } = ProductsSchema.parse(
    await allegroRequest<unknown>({
      path: `/sale/product-offers/${encodeURIComponent(offerId)}`,
      errorMessage: "Błąd podczas pobierania oferty",
      timeoutMs: TIMEOUT_MS,
      signal,
    }),
  );
  return (productSet ?? []).flatMap(({ product }) => product.id ?? []);
}
