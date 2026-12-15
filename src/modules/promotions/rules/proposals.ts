import {
  MIN_PROVEN_SCORE,
  NEW_PRIORITY_AFTER_DAYS,
  NEW_SHARE,
  PROPOSAL_COUNT,
} from "./config";
import { daysBetween } from "./dates";
import { type OfferScore, type ScoringColour, scoreColour } from "./score";

export type Proposal = {
  colourId: string;
  offerId: string;
  size: string;
  score: number;
};

export type Proposals = {
  /** Colours never highlighted, in the order of the proposal list. */
  fresh: Proposal[];
  /** Colours highlighted before, in the order of the proposal list. */
  proven: Proposal[];
};

/** One colour that may be proposed: its eligible sizes, best first, and what decides its place in the queue. */
type Candidate = {
  colour: ScoringColour;
  offers: OfferScore[];
  priority: boolean;
};

const bySizeOrder = (colour: ScoringColour) =>
  new Map(colour.sizes.map((s, i) => [s.size, i]));

const byQueue = (a: Candidate, b: Candidate): number =>
  Number(b.priority) - Number(a.priority) ||
  b.offers[0].score - a.offers[0].score ||
  (a.colour.addedOn < b.colour.addedOn
    ? -1
    : a.colour.addedOn > b.colour.addedOn
      ? 1
      : 0) ||
  (a.colour.id < b.colour.id ? -1 : a.colour.id > b.colour.id ? 1 : 0);

/**
 * Picks one size per colour (spec §2.4 and §2.5). New colours first, up to NEW_SHARE of the slots, then proven ones
 * in all remaining slots. In each group a colour of a model not yet in the group goes first. Colours of one model get
 * different sizes when another eligible size exists, also across the two groups.
 */
export const pickProposals = (
  colours: ScoringColour[],
  date: string,
): Proposals => {
  const fresh: Candidate[] = [];
  const proven: Candidate[] = [];
  for (const colour of colours) {
    const order = bySizeOrder(colour);
    const scores = scoreColour(colour, date).filter(
      (s) => s.unmet.length === 0,
    );
    if (scores.length === 0) continue;
    const isNew = scores[0].isNew;
    if (isNew && scores[0].waiting) continue;
    const offers = scores
      .filter((s) => isNew || s.score >= MIN_PROVEN_SCORE)
      .sort(
        (a, b) =>
          b.score - a.score ||
          (order.get(a.size) ?? 0) - (order.get(b.size) ?? 0),
      );
    if (offers.length === 0) continue;
    const priority =
      isNew && daysBetween(colour.addedOn, date) > NEW_PRIORITY_AFTER_DAYS;
    (isNew ? fresh : proven).push({ colour, offers, priority });
  }

  const picked: { candidate: Candidate; offer: OfferScore; isNew: boolean }[] =
    [];
  const fill = (group: Candidate[], isNew: boolean, upTo: number) => {
    const chosen = new Set<string>();
    // First pass: only models that are not in this group yet. Second pass: everything that is left.
    for (const strict of [true, false]) {
      for (const candidate of group) {
        if (picked.length >= upTo) return;
        if (chosen.has(candidate.colour.id)) continue;
        const sameModel = picked.filter(
          (p) => p.candidate.colour.model === candidate.colour.model,
        );
        if (strict && sameModel.some((p) => p.isNew === isNew)) continue;
        const taken = new Set(sameModel.map((p) => p.offer.size));
        const offer =
          candidate.offers.find((o) => !taken.has(o.size)) ??
          candidate.offers[0];
        chosen.add(candidate.colour.id);
        picked.push({ candidate, offer, isNew });
      }
    }
  };
  fill(fresh.sort(byQueue), true, Math.floor(PROPOSAL_COUNT * NEW_SHARE));
  fill(proven.sort(byQueue), false, PROPOSAL_COUNT);

  const toProposal = ({
    candidate,
    offer,
  }: (typeof picked)[number]): Proposal => ({
    colourId: candidate.colour.id,
    offerId: offer.offerId,
    size: offer.size,
    score: offer.score,
  });
  return {
    fresh: picked.filter((p) => p.isNew).map(toProposal),
    proven: picked.filter((p) => !p.isNew).map(toProposal),
  };
};
