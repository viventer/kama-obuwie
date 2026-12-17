import type { AllegroBundle } from "@/integrations/allegro/flexible-bundles";
import type { BundleCategory, BundleModel, Proposal } from "../schemas";
import { type ShopModel, type ShopOffer, withOffers } from "./models";

// Which models need a bundle (spec §3.1). What counts is where a bundle is displayed (`entryPoint` of the offer), not
// what it consists of.

export type Displayed = {
  /** A bundle made by us is displayed. */
  ours: boolean;
  /** Ids of the automatic bundles of Allegro displayed here. */
  automatic: string[];
};

/** Offer id -> what is displayed in it. An offer no bundle is displayed in has no entry. */
export function displayedBundles(
  bundles: AllegroBundle[],
): Map<string, Displayed> {
  const displayed = new Map<string, Displayed>();
  for (const bundle of bundles) {
    for (const slot of bundle.slots) {
      for (const offer of slot.offers) {
        if (!offer.entryPoint) continue;
        const entry = displayed.get(offer.id) ?? {
          ours: false,
          automatic: [],
        };
        if (bundle.createdBy === "USER") entry.ours = true;
        else entry.automatic.push(bundle.id);
        displayed.set(offer.id, entry);
      }
    }
  }
  return displayed;
}

export type NeedsBundle = {
  /** Only the offers that get the new bundle. */
  model: BundleModel;
  /** Sizes with pairs that already display our bundle. */
  coveredOffers: Proposal["coveredOffers"];
  /** Automatic bundle id -> the offers of the new model that display it. */
  automatic: Map<string, string[]>;
};

/** Null: every size with pairs has our bundle, or there is no size with pairs. */
export function classifyModel(
  model: ShopModel & { category: BundleCategory },
  displayed: Map<string, Displayed>,
): NeedsBundle | null {
  // A second offer of the same size covers it too: the buyer of that size sees our bundle there.
  const covered = (offer: ShopOffer) =>
    [offer.offerId, ...offer.duplicateIds].some(
      (id) => displayed.get(id)?.ours,
    );
  const needing = withOffers(model, (offer) => !covered(offer));
  if (needing.colours.length === 0) return null;

  const automatic = new Map<string, string[]>();
  for (const colour of needing.colours) {
    for (const { offerId } of colour.offers) {
      // Only the first offer of a size: an automatic bundle in a second one does not stand in the way.
      for (const id of displayed.get(offerId)?.automatic ?? [])
        automatic.set(id, [...(automatic.get(id) ?? []), offerId]);
    }
  }
  return {
    model: needing,
    coveredOffers: model.colours.flatMap(({ name, offers }) =>
      offers
        .filter((offer) => offer.pairs > 0 && covered(offer))
        .map(({ size }) => ({ colour: name, size })),
    ),
    automatic,
  };
}
