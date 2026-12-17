import type { AllegroBundle } from "@/integrations/allegro/flexible-bundles";
import type { Season } from "@/modules/catalog/schemas";
import type { BundleCategory, Candidate, Proposal } from "../schemas";
import { classifyModel, displayedBundles } from "./classify";
import { type ShopModel, withOffers } from "./models";
import { byNewest, listOf, pickSlots, sizesOf, splitParts } from "./pick";
import { automaticBundle, bundleCounts, type DescribeOffer } from "./relations";

type CategorisedModel = ShopModel & { category: BundleCategory };

const isCategorised = (model: ShopModel): model is CategorisedModel =>
  model.category !== null;

/**
 * The models that can be added to a bundle: with a category and pairs, and with every offer in the Allegro category of
 * the panel's one, because a slot takes only one.
 */
function candidatesOf(
  models: CategorisedModel[],
  counts: Map<string, number>,
): Candidate[] {
  return models
    .filter((model) =>
      model.colours.every((colour) =>
        colour.offers.every(
          (offer) =>
            offer.pairs === 0 ||
            offer.categoryId === model.category.allegroCategoryId,
        ),
      ),
    )
    .map((model) => ({
      ...withOffers(model),
      bundleCount: counts.get(model.key) ?? 0,
    }))
    .filter((candidate) => candidate.colours.length > 0)
    .sort(byNewest);
}

/** The proposals of a check, in the order shown, and the models to choose from. The same data give the same result. */
export function makeProposals(input: {
  models: ShopModel[];
  bundles: AllegroBundle[];
  season: Season;
  /** The day of the check in Warsaw, "YYYY-MM-DD". */
  today: string;
  describe: DescribeOffer;
  /** Whether the offer is active on Allegro, also one that matches no model. */
  isActive: (offerId: string) => boolean;
}): { proposals: Proposal[]; candidates: Candidate[] } {
  const { bundles, describe, isActive } = input;
  const models = input.models.filter(isCategorised).sort(byNewest);
  const candidates = candidatesOf(models, bundleCounts(bundles, describe));
  const displayed = displayedBundles(bundles);
  const byId = new Map(bundles.map((bundle) => [bundle.id, bundle]));

  // Bundles of this check count in the rotation too.
  const uses = new Map<string, number>();
  const proposals: Proposal[] = [];
  for (const model of models) {
    const needs = classifyModel(model, displayed);
    if (!needs) continue;
    const parts = splitParts(needs.model);
    if (parts.length === 0) continue;
    const slots = pickSlots({
      category: model.category,
      sizes: sizesOf(needs.model),
      season: input.season,
      candidates,
      uses,
    });
    for (const key of slots.flatMap((slot) => slot.modelKeys))
      uses.set(key, (uses.get(key) ?? 0) + parts.length);

    const proposal = {
      key: model.key,
      version: 1,
      edited: false,
      model: needs.model,
      coveredOffers: needs.coveredOffers,
      slots,
      automaticBundles: [...needs.automatic].flatMap(([id, displayingIds]) => {
        const bundle = byId.get(id);
        return bundle
          ? [
              automaticBundle({
                bundle,
                model,
                displayingIds,
                describe,
                isActive,
              }),
            ]
          : [];
      }),
      parts,
    };
    proposals.push({ ...proposal, list: listOf(proposal, input.today) });
  }
  return { proposals, candidates };
}
