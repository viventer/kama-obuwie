import "server-only";

import type {
  AllegroActiveOffer,
  AllegroOrderLine,
  AllegroPromoOption,
} from "@/integrations/allegro/promotions";
import { getImageUrl } from "@/lib/image-url";
import { getCategoryDisplayName } from "@/modules/catalog/categories";
import type { LegacyProductWithId } from "@/modules/catalog/legacy-schemas";
import {
  type CategoryWithId,
  type ProductWithId,
  RootCategoryValues,
} from "@/modules/catalog/schemas";
import { parseExternalId } from "@/modules/offers/externalId";
import type { OfferWithId } from "@/modules/offers/schemas";
import { normalizeSignature } from "@/modules/offers/signature";
import { warsawDate } from "../rules/dates";
import type { PromotionColour } from "../schemas";
import { colourHighlight, isRunning, type Period } from "./history";

const DAY_MS = 86_400_000;

/** One size of one colour: where an Allegro offer belongs. */
export type Slot = { colourId: string; size: string };

type Draft = {
  id: string;
  model: string;
  name: string;
  colour: string;
  imageUrl: string | null;
  category: PromotionColour["category"];
  createdOn: string | null;
  /** The sizes of the whole model in order, so neighbours are found by position. */
  sizeRun: string[];
  /** The active Allegro offer of each size. */
  active: Map<string, AllegroActiveOffer>;
};

export type Linked = {
  drafts: Draft[];
  /** Every Allegro offer id we can place, also an offer that is no longer active: its orders still count. */
  slots: Map<string, Slot>;
  /**
   * Where an order line belongs: by the id of its offer, or, for an offer that has ended and was listed again, by the
   * signature and size in its `external.id`.
   */
  slotOf: (offerId: string, externalId: string | null) => Slot | null;
  /** Active offers that match no colour. Not guessed. */
  unlinked: AllegroActiveOffer[];
  /** Active offers of accessories: not shoes, so neither shown nor counted as unlinked. */
  accessories: number;
};

const lastWord = (text: string): string => text.split(" ").at(-1) ?? text;

/** Numeric order of sizes. A double size "34-35" stands at its first number; what is not a number goes last. */
export function compareSizes(a: string, b: string): number {
  const number = (size: string) => Number.parseFloat(size.replace(",", "."));
  const [x, y] = [number(a), number(b)];
  if (Number.isNaN(x) !== Number.isNaN(y)) return Number.isNaN(x) ? 1 : -1;
  return x - y || (a < b ? -1 : a > b ? 1 : 0);
}

/**
 * Places every active Allegro offer in a colour and size: first by `allegroOffersIds.AL1` of our offer, then by the
 * signature and size of its `external.id`. What matches neither is counted in `unlinked`; accessories are left out.
 */
export function linkOffers(input: {
  offers: OfferWithId[];
  products: ProductWithId[];
  /** Old offers have no product but one of these, with the category. */
  legacyProducts: LegacyProductWithId[];
  categories: CategoryWithId[];
  active: AllegroActiveOffer[];
}): Linked {
  const products = new Map(input.products.map((p) => [p.id, p]));
  const legacy = new Map(input.legacyProducts.map((p) => [p.id, p]));
  const categories = new Map(input.categories.map((c) => [c.id, c]));

  type Doc = {
    offer: OfferWithId;
    model: string;
    category: CategoryWithId | null;
    sizes: Set<string>;
  };
  const docs: Doc[] = [];
  const slots = new Map<string, Slot>();
  const accessoryOfferIds = new Set<string>();
  const sizeRuns = new Map<string, Set<string>>();

  for (const offer of input.offers) {
    const product = offer.productId ? products.get(offer.productId) : undefined;
    const legacyProduct =
      !product && offer.legacyProductId
        ? legacy.get(offer.legacyProductId)
        : undefined;
    const categoryId = product?.categoryId ?? legacyProduct?.categoryId;
    const found = categoryId ? categories.get(categoryId) : undefined;
    // A category the page does not know is no category: the colour is shown as "Bez kategorii".
    const category =
      found && RootCategoryValues.includes(found.rootCategory) ? found : null;
    const al1 = offer.allegroOffersIds?.AL1 ?? {};
    if (
      product?.productType === "akcesoria" ||
      category?.rootCategory.includes("akcesoria")
    ) {
      for (const id of Object.values(al1)) accessoryOfferIds.add(id);
      continue;
    }
    // One string for every colour of a model: from the product, or from the signature without the colour (old offers).
    const words = normalizeSignature(offer.signature);
    const model = product
      ? `${product.brand ?? ""} ${product.manufacturerCode}`.trim()
      : words.split(" ").slice(0, -1).join(" ") || words;
    const sizes = new Set([
      ...Object.keys(offer.availability ?? {}),
      ...Object.keys(al1),
    ]);
    for (const [size, id] of Object.entries(al1)) {
      slots.set(id, { colourId: offer.id, size });
    }
    docs.push({ offer, model, category, sizes });
    const run = sizeRuns.get(model) ?? new Set<string>();
    for (const size of sizes) run.add(size);
    sizeRuns.set(model, run);
  }

  const bySignature = new Map<string, Doc>();
  for (const doc of docs) {
    const key = normalizeSignature(doc.offer.signature);
    if (key && !bySignature.has(key)) bySignature.set(key, doc);
  }
  const drafts = new Map<string, Draft>();
  const draftOf = (doc: Doc): Draft => {
    const known = drafts.get(doc.offer.id);
    if (known) return known;
    const { offer, category } = doc;
    const draft: Draft = {
      id: offer.id,
      model: doc.model,
      name: category ? getCategoryDisplayName(category) : "Bez kategorii",
      colour:
        offer.colorVariantName ?? lastWord(normalizeSignature(offer.signature)),
      imageUrl: offer.thumbnail ? getImageUrl(offer.thumbnail) : null,
      category: category
        ? { rootCategory: category.rootCategory, name: category.name }
        : null,
      createdOn: dayOf(offer.createdAt),
      sizeRun: [],
      active: new Map(),
    };
    drafts.set(offer.id, draft);
    return draft;
  };

  const docsById = new Map(docs.map((doc) => [doc.offer.id, doc]));
  const bySignatureAndSize = (
    externalId: string | null,
  ): { doc: Doc; size: string } | null => {
    if (!externalId) return null;
    const { signature, size } = parseExternalId(externalId);
    const doc = size ? bySignature.get(normalizeSignature(signature)) : null;
    return doc && size ? { doc, size } : null;
  };
  const unlinked: AllegroActiveOffer[] = [];
  let accessories = 0;
  // Offers of our own offers (`AL1`) first, then the rest by signature: an old offer with a lower id must not take the
  // place of the one that our offer points to.
  const rank = (offer: AllegroActiveOffer) => (slots.has(offer.id) ? 0 : 1);
  for (const offer of [...input.active].sort(
    (a, b) => rank(a) - rank(b) || (a.id < b.id ? -1 : 1),
  )) {
    if (accessoryOfferIds.has(offer.id)) {
      accessories += 1;
      continue;
    }
    let target: { doc: Doc; size: string } | null = null;
    const slot = slots.get(offer.id);
    if (slot) {
      const doc = docsById.get(slot.colourId);
      if (doc) target = { doc, size: slot.size };
    } else {
      target = bySignatureAndSize(offer.externalId);
    }
    const draft = target ? draftOf(target.doc) : null;
    // A second active offer for a size that has one: only the first (lowest id) is used.
    if (!target || !draft || draft.active.has(target.size)) {
      unlinked.push(offer);
      continue;
    }
    draft.active.set(target.size, offer);
    slots.set(offer.id, { colourId: draft.id, size: target.size });
    sizeRuns.get(target.doc.model)?.add(target.size);
  }

  for (const draft of drafts.values()) {
    draft.sizeRun = [...(sizeRuns.get(draft.model) ?? [])].sort(compareSizes);
  }
  const slotOf = (offerId: string, externalId: string | null): Slot | null => {
    const slot = slots.get(offerId);
    if (slot) return slot;
    const target = bySignatureAndSize(externalId);
    return target ? { colourId: target.doc.offer.id, size: target.size } : null;
  };
  return {
    drafts: [...drafts.values()],
    slots,
    slotOf,
    unlinked,
    accessories,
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
