import "server-only";

import { toGrosze } from "@/lib/money";
import type { SizingTableWithId } from "@/modules/catalog/schemas";
import {
  getProduct,
  getSizingTable,
  listLegacyProducts,
} from "@/modules/catalog/server/queries";
import { getOffer, getOffers } from "@/modules/offers/server/queries";
import type { Actor } from "@/server/auth/permissions";
import type { OfferContext } from "../types";

type OfferLink = { offerId: string; name: string };

/**
 * Allegro offer id → our offer. No query finds an offer by a value in `allegroOffersIds`, so all of them are read. The
 * list needs only names, hence the short memory.
 */
const LINKS_TTL_MS = 5 * 60_000;
let links: { until: number; read: Promise<Map<string, OfferLink>> } | null =
  null;

export function readOfferLinks(actor: Actor): Promise<Map<string, OfferLink>> {
  if (links && links.until > Date.now()) return links.read;
  const read = getOffers(actor).then(
    (offers) =>
      new Map(
        offers.flatMap(({ id, title, allegroOffersIds }) =>
          Object.values(allegroOffersIds?.AL1 ?? {}).map(
            (allegroId): [string, OfferLink] => [
              allegroId,
              { offerId: id, name: title },
            ],
          ),
        ),
      ),
  );
  links = { until: Date.now() + LINKS_TTL_MS, read };
  // A failed read must not stay.
  read.catch(() => {
    links = null;
  });
  return read;
}

/** `offerId`: ours, when the order has already told it. */
export async function readOfferContext(
  actor: Actor,
  allegroId: string,
  offerId: string | null,
): Promise<OfferContext | null> {
  const id = offerId ?? (await readOfferLinks(actor)).get(allegroId)?.offerId;
  const offer = id ? await getOffer(actor, id) : null;
  if (!offer) return null;

  const product = offer.productId
    ? await getProduct(actor, offer.productId)
    : offer.legacyProductId
      ? ((await listLegacyProducts(actor)).find(
          (legacy) => legacy.id === offer.legacyProductId,
        ) ?? null)
      : null;
  const table = product?.sizingTableId
    ? await getSizingTable(actor, product.sizingTableId)
    : null;
  const price = offer.sellingPrices?.AL1;
  return {
    allegroId,
    name: offer.title,
    imageUrl: offer.thumbnail ?? null,
    price: price ? toGrosze(price) : null,
    brand: product?.brand || null,
    producerCode: product?.manufacturerCode || null,
    sku: offer.SKU ?? null,
    sizes: Object.entries(offer.availability ?? {})
      .map(([size, { value }]) => ({
        size,
        stock: Number(value) || 0,
        insoleCm: insoleOf(table, size),
      }))
      .sort(
        (a, b) =>
          sizeNumber(a.size) - sizeNumber(b.size) ||
          a.size.localeCompare(b.size),
      ),
  };
}

const insoleOf = (
  table: SizingTableWithId | null,
  size: string,
): number | null =>
  table?.insoleLengths.find((row) => row.size === size)?.insoleLength ?? null;

/** "34-35" stands at 34, what is not a number at the end. */
const sizeNumber = (size: string): number => {
  const number = Number.parseFloat(size.replace(",", "."));
  return Number.isNaN(number) ? Number.MAX_SAFE_INTEGER : number;
};
