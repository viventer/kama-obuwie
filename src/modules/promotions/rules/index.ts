/**
 * Which offers are worth a highlight (docs/new-version/features/F7-wyroznienia/spec.md §2). Pure functions, the same
 * on the server and in the browser. `date` is always `PromotionView.date`, a calendar day `YYYY-MM-DD`.
 */
import type { PromotionColour } from "../schemas";

export type CriterionScore = {
  /** In Polish: "Zamówienia tej oferty". */
  name: string;
  /** Not rounded. */
  points: number;
  /** Not rounded either: in new colours the maximums are scaled to 100. */
  max: number;
};

export type OfferScore = {
  /** 1–100, an integer. Counted also when `unmet` is not empty. */
  score: number;
  /** In the order shown. The same criteria for every size of a colour; new colours have no effect of a highlight. */
  criteria: CriterionScore[];
  /**
   * Unmet conditions, in Polish, to follow "Nie spełnia warunków: ", e.g. "w kolorze dostępne tylko 2 rozmiary".
   * Includes a highlight already running on this offer. An offer with any of them is never proposed.
   */
  unmet: string[];
  /**
   * Why a new colour waits, a ready Polish sentence. `season`: it is not proposed until an order or the season.
   * `overdue`: in season and waiting over 30 days; show it only when the colour is not among the proposals.
   */
  waiting: { reason: "season" | "overdue"; text: string } | null;
};

/** Null when the size has no active offer. */
export function scoreOffer(
  _colour: PromotionColour,
  _size: string,
  _date: string,
): OfferScore | null {
  throw new Error("not implemented");
}

/** `PromotionView.proposals`: at most 20 offer ids in the order shown, one per colour, new colours first. */
export function pickProposals(
  _colours: PromotionColour[],
  _date: string,
): { fresh: string[]; proven: string[] } {
  throw new Error("not implemented");
}

/** Never highlighted and listed after the start of the queue in the configuration. */
export function isNewColour(_colour: PromotionColour): boolean {
  throw new Error("not implemented");
}

/**
 * The popularity of the category in the next 10 days against its yearly average: 1 is an average month. Null when the
 * category is not in the sheet; the score then counts it as 1.
 */
export function seasonIndex(
  _category: PromotionColour["category"],
  _date: string,
): number | null {
  throw new Error("not implemented");
}
