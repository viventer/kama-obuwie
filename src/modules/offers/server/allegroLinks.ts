import "server-only";

import { createHash } from "node:crypto";
import type { AllegroActiveOffer } from "@/integrations/allegro/promotions";
import type { LegacyProductWithId } from "@/modules/catalog/legacy-schemas";
import {
  type CategoryWithId,
  type ProductWithId,
  RootCategoryValues,
} from "@/modules/catalog/schemas";
import { parseExternalId } from "../externalId";
import type { OfferWithId } from "../schemas";
import { normalizeSignature } from "../signature";

// Which of our offers, and which size of it, an active Allegro offer is. Used by the highlights (F7) and the shoe
// bundles (F6).

/** One size of one colour: where an Allegro offer belongs. */
export type Slot = { colourId: string; size: string };

/** One of our offers (a colour of a model) with at least one active Allegro offer. */
export type LinkedColour = {
  /** Our offer, e.g. for its picture and creation date. */
  offer: OfferWithId;
  /** Brand and manufacturer code: one string for every colour of the model. */
  model: string;
  /**
   * The same for every colour of the model in one category of the panel, also when some of them have a product and
   * others are old offers without one. Letters and digits only.
   */
  modelKey: string;
  /** Null when our offer has no category, or one the panel does not know. */
  category: CategoryWithId | null;
  colour: string;
  /** The sizes of the whole model in order, so neighbours are found by position. */
  sizeRun: string[];
  /** The active Allegro offer of each size. */
  active: Map<string, AllegroActiveOffer>;
};

export type LinkedOffers = {
  colours: LinkedColour[];
  /** Every Allegro offer id we can place, also an offer that is no longer active: its orders still count. */
  slots: Map<string, Slot>;
  /**
   * Where an order line belongs: by the id of its offer, or, for an offer that has ended and was listed again, by the
   * signature and size in its `external.id`.
   */
  slotOf: (offerId: string, externalId: string | null) => Slot | null;
  /** Active offers that match no colour, or a size that already has an active offer. Not guessed. */
  unlinked: AllegroActiveOffer[];
  /**
   * Active offers of a size that already has one: offer id → where it belongs. They are in `unlinked` too, and not in
   * `slots` unless our offer points to them.
   */
  duplicates: Map<string, Slot>;
  /** Active offers of accessories: not shoes, so neither shown nor counted as unlinked. */
  accessories: number;
};

const lastWord = (text: string): string => text.split(" ").at(-1) ?? text;

/** Numeric order of sizes. A double size "34-35" stands at its first number; what is not a number goes last. */
function compareSizes(a: string, b: string): number {
  const number = (size: string) => Number.parseFloat(size.replace(",", "."));
  const [x, y] = [number(a), number(b)];
  if (Number.isNaN(x) !== Number.isNaN(y)) return Number.isNaN(x) ? 1 : -1;
  return x - y || (a < b ? -1 : a > b ? 1 : 0);
}

const modelKeyOf = (model: string, category: CategoryWithId | null): string =>
  `m${createHash("sha256")
    .update(`${model}\n${category?.id ?? ""}`)
    .digest("hex")
    .slice(0, 16)}`;

/**
 * Places every active Allegro offer in a colour and size: first by `allegroOffersIds.AL1` of our offer, then by the
 * signature and size of its `external.id`. What matches neither is counted in `unlinked`; accessories are left out.
 * Reads nothing, so it checks no access.
 */
export function linkAllegroOffers(input: {
  offers: OfferWithId[];
  products: ProductWithId[];
  /** Old offers have no product but one of these, with the category. */
  legacyProducts: LegacyProductWithId[];
  categories: CategoryWithId[];
  active: AllegroActiveOffer[];
}): LinkedOffers {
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
  const colours = new Map<string, LinkedColour>();
  const colourOf = (doc: Doc): LinkedColour => {
    const known = colours.get(doc.offer.id);
    if (known) return known;
    const { offer, model, category } = doc;
    const colour: LinkedColour = {
      offer,
      model,
      modelKey: modelKeyOf(model, category),
      category,
      colour:
        offer.colorVariantName ?? lastWord(normalizeSignature(offer.signature)),
      sizeRun: [],
      active: new Map(),
    };
    colours.set(offer.id, colour);
    return colour;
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
  const duplicates = new Map<string, Slot>();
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
    const colour = target ? colourOf(target.doc) : null;
    // A second active offer for a size that has one: only the first (lowest id) is used.
    if (!target || !colour || colour.active.has(target.size)) {
      unlinked.push(offer);
      if (target)
        duplicates.set(offer.id, {
          colourId: target.doc.offer.id,
          size: target.size,
        });
      continue;
    }
    colour.active.set(target.size, offer);
    slots.set(offer.id, { colourId: target.doc.offer.id, size: target.size });
    sizeRuns.get(target.doc.model)?.add(target.size);
  }

  for (const colour of colours.values()) {
    colour.sizeRun = [...(sizeRuns.get(colour.model) ?? [])].sort(compareSizes);
  }
  const slotOf = (offerId: string, externalId: string | null): Slot | null => {
    const slot = slots.get(offerId);
    if (slot) return slot;
    const target = bySignatureAndSize(externalId);
    return target ? { colourId: target.doc.offer.id, size: target.size } : null;
  };
  return {
    colours: [...colours.values()],
    slots,
    slotOf,
    unlinked,
    duplicates,
    accessories,
  };
}
