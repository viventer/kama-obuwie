import { addCalendarDays } from "@/lib/datetime";
import type { Season } from "@/modules/catalog/schemas";
import {
  type BundleCategory,
  type BundleModel,
  type Candidate,
  MAX_CATEGORIES,
  MAX_OFFERS_IN_SLOT,
  MIN_CATEGORIES,
  type Proposal,
  type ProposalPart,
  type ProposalSlot,
} from "../schemas";

// The choice of shoes for a bundle (spec §3.3). Everything is deterministic: a tie ends at the key of the model.

/** From this many sizes of the new model a shoe is good enough to take turns with others. */
const ENOUGH_SIZES = 5;
/** "Nowe": listed in the last days. */
const NEW_DAYS = 30;

type Colour = BundleModel["colours"][number];
type Sizes = ReadonlySet<string>;

export const sizesOf = (model: Pick<BundleModel, "colours">): Set<string> =>
  new Set(model.colours.flatMap((colour) => colour.offers.map((o) => o.size)));

/** Availability counted only in `sizes`, those of the new model. */
function availability(colours: Colour[], sizes: Sizes) {
  const found = new Set<string>();
  let pairs = 0;
  for (const colour of colours) {
    for (const offer of colour.offers) {
      if (!sizes.has(offer.size)) continue;
      found.add(offer.size);
      pairs += offer.pairs;
    }
  }
  return { sizes: found.size, pairs };
}

const compareText = (a: string, b: string) => (a < b ? -1 : a > b ? 1 : 0);

/**
 * The offers of one slot: whole colours of its models, the best available first, within the limit. Each model gets its
 * best colour before any gets a second one. `modelKeys` are those that got in.
 */
export function slotOffers(
  models: Pick<Candidate, "key" | "colours">[],
  sizes: Sizes,
): { offerIds: string[]; modelKeys: string[] } {
  const ranked = models.map((model) =>
    model.colours
      .map((colour) => ({ colour, ...availability([colour], sizes) }))
      .sort(
        (a, b) =>
          b.sizes - a.sizes ||
          b.pairs - a.pairs ||
          compareText(a.colour.name, b.colour.name),
      )
      .map(({ colour }) => colour.offers.map((offer) => offer.offerId)),
  );
  const chosen = models.map(() => new Set<string[]>());
  let count = 0;
  const take = (model: number, offerIds: string[]): boolean => {
    if (count + offerIds.length > MAX_OFFERS_IN_SLOT) return false;
    chosen[model].add(offerIds);
    count += offerIds.length;
    return true;
  };
  ranked.forEach((colours, model) => {
    colours.some((offerIds) => take(model, offerIds));
  });
  ranked.forEach((colours, model) => {
    for (const offerIds of colours)
      if (!chosen[model].has(offerIds)) take(model, offerIds);
  });
  return {
    offerIds: chosen.flatMap((colours) => [...colours].flat()),
    modelKeys: models
      .filter((_, model) => chosen[model].size > 0)
      .map((model) => model.key),
  };
}

type Ranked = { candidate: Candidate; sizes: number; pairs: number };

/**
 * Those with enough sizes take turns: the one in the fewest bundles wins, then the one with more pairs. The others are
 * taken only when nobody has enough, the best available first.
 */
function rank(uses: ReadonlyMap<string, number>) {
  const count = ({ key, bundleCount }: Candidate) =>
    bundleCount + (uses.get(key) ?? 0);
  return (a: Ranked, b: Ranked): number => {
    const [enoughA, enoughB] = [
      a.sizes >= ENOUGH_SIZES,
      b.sizes >= ENOUGH_SIZES,
    ];
    if (enoughA !== enoughB) return enoughA ? -1 : 1;
    const first = enoughA
      ? count(a.candidate) - count(b.candidate)
      : b.sizes - a.sizes;
    return (
      first ||
      b.pairs - a.pairs ||
      compareText(a.candidate.key, b.candidate.key)
    );
  };
}

/**
 * The slots next to a new model: other categories of the same root, of the season, one Allegro category each. `uses` are
 * the bundles of this check that each model is already in. At most four; when there are more categories, those whose
 * best model wins the ranking above.
 */
export function pickSlots(input: {
  category: BundleCategory;
  /** The sizes of the new model that get the bundle. */
  sizes: Sizes;
  season: Season;
  candidates: Candidate[];
  uses: ReadonlyMap<string, number>;
}): ProposalSlot[] {
  const { category, sizes, season } = input;
  const byCategory = new Map<string, Ranked[]>();
  for (const candidate of input.candidates) {
    const own = candidate.category;
    if (
      own.rootCategory !== category.rootCategory ||
      own.allegroCategoryId === category.allegroCategoryId ||
      !own.seasons.includes(season)
    )
      continue;
    const found = availability(candidate.colours, sizes);
    if (found.sizes === 0) continue;
    const group = byCategory.get(own.allegroCategoryId) ?? [];
    group.push({ candidate, ...found });
    byCategory.set(own.allegroCategoryId, group);
  }

  const compare = rank(input.uses);
  const groups = [...byCategory.values()].map((group) => group.sort(compare));
  groups.sort((a, b) => compare(a[0], b[0]));

  const slots: ProposalSlot[] = [];
  for (const [first, second] of groups) {
    if (slots.length === MAX_CATEGORIES - 1) break;
    // A second model only when the first one lacks sizes.
    const models = (
      first.sizes < ENOUGH_SIZES && second ? [first, second] : [first]
    ).map((ranked) => ranked.candidate);
    const { offerIds, modelKeys } = slotOffers(models, sizes);
    const main = models.find((model) => model.key === modelKeys[0]);
    if (main) slots.push({ category: main.category, modelKeys, offerIds });
  }
  return slots;
}

/**
 * The slots as a person chose them (`UpdateProposalSchema` keys), with their offers. Also categories of other seasons
 * are allowed. A string is why they cannot be: a Polish sentence for the person.
 */
export function chosenSlots(
  keys: string[][],
  candidates: Candidate[],
  model: BundleModel,
): ProposalSlot[] | string {
  const byKey = new Map(candidates.map((item) => [item.key, item]));
  const sizes = sizesOf(model);
  const taken = new Set([model.category.allegroCategoryId]);
  const slots: ProposalSlot[] = [];
  for (const slotKeys of keys) {
    const models = slotKeys.flatMap((key) => byKey.get(key) ?? []);
    if (models.length !== slotKeys.length)
      return "Tego modelu nie ma już wśród dostępnych. Odśwież stronę i wybierz inny.";
    const { category } = models[0];
    if (
      models.some(
        (item) => item.category.rootCategory !== model.category.rootCategory,
      )
    )
      return "Do zestawu można dodać tylko obuwie z tej samej kategorii głównej co nowy model.";
    if (
      models.some(
        (item) =>
          item.category.allegroCategoryId !== category.allegroCategoryId,
      )
    )
      return "Oba modele w jednym miejscu zestawu muszą być z tej samej kategorii.";
    if (taken.has(category.allegroCategoryId))
      return "Każda kategoria może być w zestawie tylko raz.";
    taken.add(category.allegroCategoryId);

    const { offerIds, modelKeys } = slotOffers(models, sizes);
    if (modelKeys.length !== slotKeys.length)
      return "Te modele mają razem za dużo ofert na jedną kategorię (limit to 30). Zostaw jeden.";
    slots.push({ category, modelKeys, offerIds });
  }
  return slots;
}

/**
 * One bundle per 30 offers of the new model, in whole colours and in their order. A colour with more offers than that
 * cannot be in any bundle and is left out: it would take over 30 sizes.
 */
export function splitParts(model: BundleModel): ProposalPart[] {
  const parts: ProposalPart[] = [];
  for (const colour of model.colours) {
    const offerIds = colour.offers.map((offer) => offer.offerId);
    if (offerIds.length > MAX_OFFERS_IN_SLOT) continue;
    const last = parts.at(-1);
    if (last && last.offerIds.length + offerIds.length <= MAX_OFFERS_IN_SLOT) {
      last.colours.push(colour.name);
      last.offerIds.push(...offerIds);
    } else {
      parts.push({
        number: parts.length + 1,
        colours: [colour.name],
        offerIds,
        sentOfferIds: null,
        sentVersion: null,
        published: false,
      });
    }
  }
  return parts;
}

/** The tab of a proposal. `today` is the day of the check in Warsaw. */
export function listOf(
  proposal: {
    model: Pick<BundleModel, "listedOn">;
    slots: unknown[];
    coveredOffers: unknown[];
  },
  today: string,
): Proposal["list"] {
  const { model, slots, coveredOffers } = proposal;
  if (slots.length + 1 < MIN_CATEGORIES || coveredOffers.length > 0)
    return "attention";
  return model.listedOn && model.listedOn >= addCalendarDays(today, -NEW_DAYS)
    ? "new"
    : "older";
}

/** The order shown: the newest first, models without a date last. */
export function byNewest(
  a: Pick<BundleModel, "listedOn" | "name" | "key">,
  b: Pick<BundleModel, "listedOn" | "name" | "key">,
): number {
  return (
    compareText(b.listedOn ?? "", a.listedOn ?? "") ||
    a.name.localeCompare(b.name, "pl") ||
    compareText(a.key, b.key)
  );
}
