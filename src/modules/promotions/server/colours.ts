import "server-only";

import type {
  AllegroActiveOffer,
  AllegroOrderLine,
  AllegroPromoOption,
} from "@/integrations/allegro/promotions";
import { getImageUrl } from "@/lib/image-url";
import { getCategoryDisplayName } from "@/modules/catalog/categories";
import {
  type LinkedOffers,
  linkAllegroOffers,
} from "@/modules/offers/server/service";
import { warsawDate } from "../rules/dates";
import type { PromotionColour } from "../schemas";
import { colourHighlight, isRunning, type Period } from "./history";

const DAY_MS = 86_400_000;

type Draft = {
  id: string;
  model: string;
  name: string;
  sku?: string;
  colour: string;
  imageUrl: string | null;
  category: PromotionColour["category"];
  createdOn: string | null;
  /** The sizes of the whole model in order, so neighbours are found by position. */
  sizeRun: string[];
  /** The active Allegro offer of each size. */
  active: Map<string, AllegroActiveOffer>;
};

/** The offers placed by `linkAllegroOffers`, with the colours as this page shows them. */
export type Linked = Omit<LinkedOffers, "colours"> & { drafts: Draft[] };

export function linkOffers(
  input: Parameters<typeof linkAllegroOffers>[0],
): Linked {
  const { colours, ...linked } = linkAllegroOffers(input);
  return {
    ...linked,
    drafts: colours.map(
      ({ offer, model, category, colour, sizeRun, active }) => ({
        id: offer.id,
        sku: offer.SKU?.trim() || undefined,
        model,
        name: category ? getCategoryDisplayName(category) : "Bez kategorii",
        colour,
        imageUrl: offer.thumbnail ? getImageUrl(offer.thumbnail) : null,
        category: category
          ? { rootCategory: category.rootCategory, name: category.name }
          : null,
        createdOn: dayOf(offer.createdAt),
        sizeRun,
        active,
      }),
    ),
  };
}

function dayOf(iso: string | undefined): string | null {
  const time = iso ? Date.parse(iso) : Number.NaN;
  return Number.isNaN(time) ? null : warsawDate(new Date(time));
}

/**
 * The colours of the page: statistics of the last 30 days and the highlight of each colour. An order is one order, so
 * a colour counts an order with two of its sizes once.
 */
export function assembleColours(input: {
  linked: Linked;
  fetchedAt: Date;
  /** The start of the order data, to know whether a highlight is covered by it. */
  ordersFrom: Date;
  promo: AllegroPromoOption[];
  orders: AllegroOrderLine[];
  periods: Period[];
}): PromotionColour[] {
  const { linked, fetchedAt, ordersFrom } = input;
  const now = fetchedAt.getTime();
  const since = now - 30 * DAY_MS;
  const promoById = new Map(input.promo.map((p) => [p.offerId, p]));

  // colour → order → earliest purchase time, and the same per size.
  const byColour = new Map<string, Map<string, number>>();
  const bySize = new Map<string, Map<string, number>>();
  const remember = (
    map: Map<string, Map<string, number>>,
    key: string,
    orderId: string,
    time: number,
  ) => {
    const orders = map.get(key) ?? new Map<string, number>();
    orders.set(orderId, Math.min(orders.get(orderId) ?? time, time));
    map.set(key, orders);
  };
  for (const line of input.orders) {
    // In memory only: the signature of the order line is not kept anywhere.
    const slot = linked.slotOf(line.offerId, line.externalId);
    if (!slot) continue;
    const time = Date.parse(line.boughtAt);
    remember(byColour, slot.colourId, line.orderId, time);
    remember(bySize, `${slot.colourId}\n${slot.size}`, line.orderId, time);
  }
  const count = (
    orders: Map<string, number> | undefined,
    from: number,
    to: number,
  ) => [...(orders?.values() ?? [])].filter((t) => t >= from && t <= to).length;

  const periodsByColour = new Map<string, Period[]>();
  for (const period of input.periods) {
    // A size listed again has a new offer id: the period still knows its colour.
    const colourId =
      linked.slots.get(period.offerId)?.colourId ?? period.colourId;
    if (!colourId) continue;
    const list = periodsByColour.get(colourId) ?? [];
    list.push(period);
    periodsByColour.set(colourId, list);
  }

  // A colour is "once highlighted" when any offer it ever had is on the list of promotion options.
  const listedColours = new Set<string>();
  for (const [offerId, slot] of linked.slots) {
    if (promoById.has(offerId)) listedColours.add(slot.colourId);
  }

  return linked.drafts.map((draft) => {
    const sizes = draft.sizeRun.map((size) => {
      const active = draft.active.get(size);
      return {
        offerId: active?.id ?? null,
        size,
        pairs: Math.floor(active?.pairs ?? 0),
        orders: count(bySize.get(`${draft.id}\n${size}`), since, now),
        visits: Math.floor(active?.visits ?? 0),
        watchers: Math.floor(active?.watchers ?? 0),
        highlighted: active ? isRunning(promoById.get(active.id), now) : false,
      };
    });

    const running = sizes.flatMap((size) => {
      const option =
        size.highlighted && size.offerId
          ? promoById.get(size.offerId)
          : undefined;
      return option?.basePackage ? [option.basePackage] : [];
    });
    const colourOrders = byColour.get(draft.id);
    return {
      id: draft.id,
      model: draft.model,
      name: draft.name,
      sku: draft.sku,
      colour: draft.colour,
      imageUrl: draft.imageUrl,
      category: draft.category,
      createdOn: draft.createdOn,
      orders: count(colourOrders, since, now),
      visits: sizes.reduce((sum, size) => sum + size.visits, 0),
      highlight: colourHighlight({
        periods: periodsByColour.get(draft.id) ?? [],
        running: running.map((pkg) => pkg.validTo),
        everListed: listedColours.has(draft.id),
        salesBetween: (from, to) => count(colourOrders, from, to),
        now,
        ordersFrom: ordersFrom.getTime(),
      }),
      sizes,
    };
  });
}
