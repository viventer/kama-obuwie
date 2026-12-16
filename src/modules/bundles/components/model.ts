/** What the page computes from the proposals and the candidates. Pure, without React. */
import type { Season } from "@/modules/catalog/schemas";
import type { ActionItem } from "@/server/background-actions/types";
import {
  type BundleModel,
  type Candidate,
  MIN_CATEGORIES,
  type Proposal,
  parsePartItemKey,
  type UpdateProposalInput,
} from "../schemas";
import { pluralForm } from "./format";

export const offersOf = (model: Pick<BundleModel, "colours">) =>
  model.colours.flatMap((colour) => colour.offers);

/** Pairs of the model in every size it has an offer for, its colours together. */
export function pairsBySize(
  model: Pick<BundleModel, "colours">,
): Map<string, number> {
  const pairs = new Map<string, number>();
  for (const offer of offersOf(model))
    pairs.set(offer.size, (pairs.get(offer.size) ?? 0) + offer.pairs);
  return pairs;
}

/** The sizes a proposal is about: not the ones that only have our bundle already, they would look sold out. */
export function proposalSizes({ model, coveredOffers }: Proposal): string[] {
  const available = pairsBySize(model);
  const covered = new Set(coveredOffers.map(({ size }) => size));
  return model.sizes.filter(
    (size) => available.has(size) || !covered.has(size),
  );
}

/** "41–44", "38, 40": in the order of the sizes of the model, neighbours as a range. */
function ranges(sizes: string[], order: string[]): string {
  const at = (size: string) => {
    const index = order.indexOf(size);
    return index < 0 ? order.length : index;
  };
  const sorted = [...new Set(sizes)].sort(
    (a, b) => at(a) - at(b) || a.localeCompare(b, "pl", { numeric: true }),
  );
  const groups: string[][] = [];
  for (const size of sorted) {
    const group = groups[groups.length - 1];
    if (group && at(size) === at(group[group.length - 1]) + 1) group.push(size);
    else groups.push([size]);
  }
  return groups
    .map((group) =>
      group.length > 1 ? `${group[0]}–${group[group.length - 1]}` : group[0],
    )
    .join(", ");
}

/** "Rozmiary 41–44 mają już Wasz zestaw. Ten obejmie tylko pozostałe." With several colours they are named. */
export function coveredText({
  model,
  coveredOffers,
}: Proposal): string | undefined {
  if (coveredOffers.length === 0) return undefined;
  const colours = new Set([
    ...model.colours.map((colour) => colour.name),
    ...coveredOffers.map(({ colour }) => colour),
  ]);
  const listed =
    colours.size > 1
      ? [...new Set(coveredOffers.map(({ colour }) => colour))]
          .map(
            (colour) =>
              `${colour} ${ranges(
                coveredOffers
                  .filter((offer) => offer.colour === colour)
                  .map(({ size }) => size),
                model.sizes,
              )}`,
          )
          .join("; ")
      : ranges(
          coveredOffers.map(({ size }) => size),
          model.sizes,
        );
  const one = coveredOffers.length === 1;
  return `${one ? "Rozmiar" : "Rozmiary"} ${listed} ${one ? "ma" : "mają"} już Wasz zestaw. Ten obejmie tylko pozostałe.`;
}

export const categoryCount = (proposal: Proposal): number =>
  1 + proposal.slots.length;

export const isReady = (proposal: Proposal): boolean =>
  categoryCount(proposal) >= MIN_CATEGORIES;

export const unpublishedParts = (proposal: Proposal) =>
  proposal.parts.filter((part) => !part.published);

/** The automatic bundles that publishing this proposal will still delete. */
export const pendingRemovals = (proposal: Proposal) =>
  proposal.automaticBundles.filter((bundle) => !bundle.deleted);

/**
 * The unpublished parts whose offers displayed an automatic bundle that is already deleted: until they get ours, they
 * have none. Known from the proposal alone, also after a stopped action or a dead worker.
 */
export function partsAfterRemoval(proposal: Proposal) {
  const removed = new Set(
    proposal.automaticBundles
      .filter((bundle) => bundle.deleted)
      .flatMap((bundle) => bundle.offerIds),
  );
  return unpublishedParts(proposal).filter((part) =>
    part.offerIds.some((offerId) => removed.has(offerId)),
  );
}

/** Keys of the proposals with a part in an action of publishing. */
export const busyKeys = (itemKeys: string[]): Set<string> =>
  new Set(itemKeys.map((itemKey) => parsePartItemKey(itemKey).key));

// ---------- What publishing will do ----------

export type PublishSummary = {
  sets: number;
  models: number;
  /** Unique ids: two proposals can name the same bundle. */
  removedBundles: number;
  /** The new models those bundles are in. */
  removedFrom: string[];
  /** Other models left without a bundle, without those that get one in this action. */
  withoutBundle: string[];
};

export function publishSummary(proposals: Proposal[]): PublishSummary {
  const published = new Set(proposals.map(({ key }) => key));
  const bundles = new Set<string>();
  const others = new Map<string, string>();
  for (const proposal of proposals)
    for (const bundle of pendingRemovals(proposal)) {
      bundles.add(bundle.id);
      for (const { key, name } of bundle.otherModels)
        if (key === null || !published.has(key)) others.set(key ?? name, name);
    }
  return {
    sets: proposals.reduce((sum, p) => sum + unpublishedParts(p).length, 0),
    models: proposals.length,
    removedBundles: bundles.size,
    removedFrom: proposals
      .filter((proposal) => pendingRemovals(proposal).length > 0)
      .map((proposal) => proposal.model.name),
    withoutBundle: [...others.values()],
  };
}

// ---------- Changes of a proposal ----------

/** What a change does. The slot is named by its Allegro category, so it is found again after the data changed. */
export type SlotChange =
  | { kind: "change"; category: string; from: string; to: string }
  | { kind: "add"; category: string; to: string }
  | { kind: "addCategory"; to: string }
  | { kind: "remove"; category: string; from: string };

/** The slots to send, or null when the proposal no longer has what the change was about. */
export function changedSlots(
  proposal: Proposal,
  change: SlotChange,
): UpdateProposalInput["slots"] | null {
  const slots = proposal.slots.map((slot) => ({
    category: slot.category.allegroCategoryId,
    modelKeys: [...slot.modelKeys],
  }));
  if (change.kind === "addCategory")
    slots.push({ category: "", modelKeys: [change.to] });
  else {
    const slot = slots.find((item) => item.category === change.category);
    if (!slot) return null;
    if (change.kind === "add") slot.modelKeys.push(change.to);
    else {
      const index = slot.modelKeys.indexOf(change.from);
      if (index < 0) return null;
      if (change.kind === "change") slot.modelKeys[index] = change.to;
      else slot.modelKeys.splice(index, 1);
    }
  }
  return slots
    .filter((slot) => slot.modelKeys.length > 0)
    .map(({ modelKeys }) => ({ modelKeys }));
}

// ---------- The choice of a model ----------

export type PickerOption = {
  candidate: Candidate;
  offSeason: boolean;
  /** Sizes the new model has offers in that the candidate has pairs in, and those pairs. */
  sizes: number;
  pairs: number;
};

/**
 * The models that can go to a slot (`category`) or to a new one (no `category`): from the same root, not in the
 * proposal yet. Categories outside the season of the check come last, then the best available in the new model's sizes.
 */
export function pickerOptions(
  proposal: Proposal,
  candidates: Candidate[],
  season: Season,
  category?: string,
): PickerOption[] {
  const root = proposal.model.category.rootCategory;
  const used = new Set([
    proposal.key,
    ...proposal.slots.flatMap((slot) => slot.modelKeys),
  ]);
  const taken = new Set([
    proposal.model.category.allegroCategoryId,
    ...proposal.slots.map((slot) => slot.category.allegroCategoryId),
  ]);
  // As `sizesOf` of the server counts them: a size without an offer of the new model gets no shoes.
  const newSizes = [...pairsBySize(proposal.model).keys()];
  return candidates
    .filter(
      (candidate) =>
        candidate.category.rootCategory === root &&
        !used.has(candidate.key) &&
        (category === undefined
          ? !taken.has(candidate.category.allegroCategoryId)
          : candidate.category.allegroCategoryId === category),
    )
    .map((candidate) => {
      const available = pairsBySize(candidate);
      const inSizes = newSizes.flatMap((size) => available.get(size) ?? []);
      return {
        candidate,
        offSeason: !candidate.category.seasons.includes(season),
        sizes: inSizes.length,
        pairs: inSizes.reduce((sum, pairs) => sum + pairs, 0),
      };
    })
    .sort(
      (a, b) =>
        Number(a.offSeason) - Number(b.offSeason) ||
        b.sizes - a.sizes ||
        b.pairs - a.pairs ||
        a.candidate.bundleCount - b.candidate.bundleCount ||
        a.candidate.name.localeCompare(b.candidate.name, "pl"),
    );
}

// ---------- Failures of publishing ----------

/** The reason as the band of actions writes it (`CaseRows`). */
function reasonOf(item: ActionItem): string {
  const reason = item.reason ?? "";
  if (item.state !== "transient_error") return reason;
  const attempts = `${item.attempts} ${pluralForm(item.attempts, ["próba", "próby", "prób"])}`;
  return `${reason.replace(/\.$/, "")}. ${attempts}.`;
}

/**
 * The last failed publishing of every part that is not published yet, by proposal key. `newestFirst` holds the items of
 * the actions started after the check: the item key is the same after every check.
 */
export function publishFailures(
  proposals: Proposal[],
  newestFirst: ActionItem[][],
): Map<string, Array<{ number: number; reason: string }>> {
  const last = new Map<string, ActionItem>();
  // A skipped item was never tried: the result before it still stands.
  for (const items of newestFirst)
    for (const item of items)
      if (item.state !== "skipped" && !last.has(item.key))
        last.set(item.key, item);

  const failures = new Map<string, Array<{ number: number; reason: string }>>();
  for (const [itemKey, item] of last) {
    if (item.state !== "data_error" && item.state !== "transient_error")
      continue;
    const { key, number } = parsePartItemKey(itemKey);
    const proposal = proposals.find((entry) => entry.key === key);
    if (!proposal?.parts.some((p) => p.number === number && !p.published))
      continue;
    failures.set(
      key,
      [...(failures.get(key) ?? []), { number, reason: reasonOf(item) }].sort(
        (a, b) => a.number - b.number,
      ),
    );
  }
  return failures;
}
