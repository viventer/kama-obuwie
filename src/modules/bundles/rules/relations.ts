import type { AllegroBundle } from "@/integrations/allegro/flexible-bundles";
import { getCategoryDisplayName } from "@/modules/catalog/categories";
import type { AutomaticBundle, BrokenBundle, BundleCategory } from "../schemas";
import { activeOfferIds, type ShopModel } from "./models";

// What the bundles on Allegro mean for the page: what an automatic one offers, which of ours nobody can buy.

/** What an offer of a bundle is. For one that is not of the panel: its name from Allegro. */
export type OfferInfo = {
  name: string;
  /** Null: the offer matches no model of the panel. */
  modelKey: string | null;
  category: BundleCategory | null;
};

export type DescribeOffer = (offerId: string) => OfferInfo;

const unique = (values: string[]) => [...new Set(values)];

/**
 * What the delete of an automatic bundle means for the confirmation of one model. `displayingIds`: the offers of the
 * model that display it. `isActive`: an ended offer displays nothing, so it loses nothing.
 */
export function automaticBundle(input: {
  bundle: AllegroBundle;
  model: ShopModel;
  displayingIds: string[];
  describe: DescribeOffer;
  isActive: (offerId: string) => boolean;
}): AutomaticBundle {
  const { bundle, model, describe } = input;
  const own = new Set(activeOfferIds(model));
  const isOwn = (id: string) =>
    own.has(id) || describe(id).modelKey === model.key;

  const others = bundle.slots.filter(
    (slot) => !slot.offers.some((offer) => isOwn(offer.id)),
  );
  const offered = (others.length > 0 ? others : bundle.slots)
    .flatMap((slot) => slot.offers)
    .filter((offer) => !isOwn(offer.id));

  const otherModels = new Map<string, AutomaticBundle["otherModels"][number]>();
  for (const slot of bundle.slots) {
    for (const { id, entryPoint } of slot.offers) {
      if (!entryPoint || !input.isActive(id) || isOwn(id)) continue;
      const { name, modelKey, category } = describe(id);
      otherModels.set(modelKey ?? name, {
        key: modelKey,
        name: category ? `${getCategoryDisplayName(category)} ${name}` : name,
      });
    }
  }
  return {
    id: bundle.id,
    with:
      unique(offered.map((offer) => describe(offer.id).name)).join(", ") ||
      "inne oferty tego modelu",
    offerIds: input.displayingIds,
    deleted: false,
    otherModels: [...otherModels.values()],
  };
}

/** A slot without a single offer that can be bought. */
export const soldOutSlots = (bundle: AllegroBundle) =>
  bundle.slots.filter((slot) => slot.offers.every((offer) => !offer.available));

/**
 * Our bundles that are displayed in an active offer of shoes, but cannot be bought because a whole slot is sold out. One
 * row per model and bundle.
 */
export function brokenBundles(input: {
  bundles: AllegroBundle[];
  models: ShopModel[];
  describe: DescribeOffer;
  offerUrl: (offerId: string) => string;
}): BrokenBundle[] {
  const { describe } = input;
  const modelOf = new Map(
    input.models.flatMap((model) =>
      activeOfferIds(model).map((id) => [id, model] as const),
    ),
  );
  const rows: BrokenBundle[] = [];
  for (const bundle of input.bundles) {
    if (bundle.createdBy !== "USER") continue;
    const soldOut = soldOutSlots(bundle);
    if (soldOut.length === 0) continue;

    const displaying = new Map<ShopModel, string[]>();
    for (const slot of bundle.slots) {
      for (const { id, entryPoint } of slot.offers) {
        const model = entryPoint ? modelOf.get(id) : undefined;
        if (model)
          displaying.set(model, [...(displaying.get(model) ?? []), id]);
      }
    }
    if (displaying.size === 0) continue;

    const gone = soldOut.map((slot) => {
      const offers = slot.offers.map((offer) => describe(offer.id));
      return {
        category: offers.find((o) => o.category)?.category?.name ?? null,
        products: unique(offers.map((offer) => offer.name)),
      };
    });
    for (const [model, offerIds] of displaying) {
      rows.push({
        bundleId: bundle.id,
        modelName: model.name,
        category: model.category,
        offerCount: offerIds.length,
        soldOut: gone,
        href: input.offerUrl(offerIds[0]),
      });
    }
  }
  return rows.sort(
    (a, b) =>
      a.modelName.localeCompare(b.modelName, "pl") ||
      a.bundleId.localeCompare(b.bundleId),
  );
}

/** Model key -> the number of bundles on Allegro that have any of its offers, in any slot. */
export function bundleCounts(
  bundles: AllegroBundle[],
  describe: DescribeOffer,
): Map<string, number> {
  const counts = new Map<string, number>();
  for (const bundle of bundles) {
    const keys = bundle.slots.flatMap((slot) =>
      slot.offers.flatMap((offer) => describe(offer.id).modelKey ?? []),
    );
    for (const key of unique(keys)) counts.set(key, (counts.get(key) ?? 0) + 1);
  }
  return counts;
}
