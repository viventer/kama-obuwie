import type { PromotionColour } from "../schemas";
import {
  MIN_PROVEN_SCORE,
  NEW_PRIORITY_AFTER_DAYS,
  NEW_SHARE,
  PROPOSAL_COUNT,
} from "./config";
import { colourFacts, type OfferScore, scoreColour } from "./score";

/** One colour that may be proposed: its eligible sizes, best first, and what decides its place in the queue. */
type Candidate = {
  colour: PromotionColour;
  offers: { offerId: string; size: string; score: OfferScore }[];
  priority: boolean;
};

const compare = (a: string, b: string): number => (a < b ? -1 : a > b ? 1 : 0);

const byQueue = (a: Candidate, b: Candidate): number =>
  Number(b.priority) - Number(a.priority) ||
  b.offers[0].score.score - a.offers[0].score.score ||
  compare(a.colour.createdOn ?? "", b.colour.createdOn ?? "") ||
  compare(a.colour.id, b.colour.id);

/**
 * Picks one size per colour (spec §2.4 and §2.5). New colours first, up to NEW_SHARE of the slots, then proven ones
 * in all remaining slots. In each group a colour of a model not yet in the group goes first. Colours of one model get
 * different sizes when another eligible size exists, also across the two groups.
 */
export const pickProposals = (
  colours: PromotionColour[],
  date: string,
): { fresh: string[]; proven: string[] } => {
  const fresh: Candidate[] = [];
  const proven: Candidate[] = [];
  for (const colour of colours) {
    const facts = colourFacts(colour, date);
    if (facts.waitingForSeason) continue;
    const offers = scoreColour(colour, date)
      .filter(
        ({ score }) =>
          score.unmet.length === 0 &&
          (facts.isNew || score.score >= MIN_PROVEN_SCORE),
      )
      .map(({ size, score }) => ({
        offerId: size.offerId,
        size: size.size,
        score,
      }))
      // The sort is stable, so equal scores keep the order of the size run.
      .sort((a, b) => b.score.score - a.score.score);
    if (offers.length === 0) continue;
    const priority =
      facts.isNew &&
      facts.daysSinceCreated !== null &&
      facts.daysSinceCreated > NEW_PRIORITY_AFTER_DAYS;
    (facts.isNew ? fresh : proven).push({ colour, offers, priority });
  }

  const picked: {
    candidate: Candidate;
    offerId: string;
    size: string;
    isNew: boolean;
  }[] = [];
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
        const taken = new Set(sameModel.map((p) => p.size));
        const offer =
          candidate.offers.find((o) => !taken.has(o.size)) ??
          candidate.offers[0];
        chosen.add(candidate.colour.id);
        picked.push({
          candidate,
          offerId: offer.offerId,
          size: offer.size,
          isNew,
        });
      }
    }
  };
  fill(fresh.sort(byQueue), true, Math.floor(PROPOSAL_COUNT * NEW_SHARE));
  fill(proven.sort(byQueue), false, PROPOSAL_COUNT);

  return {
    fresh: picked.filter((p) => p.isNew).map((p) => p.offerId),
    proven: picked.filter((p) => !p.isNew).map((p) => p.offerId),
  };
};
