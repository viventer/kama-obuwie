import type { PromotionColour } from "../schemas";
import {
  COOLDOWN_DAYS,
  CRITERIA,
  type CriterionKey,
  CURVES,
  MIN_AVAILABLE_SIZES,
  MIN_NEW_SEASON_INDEX,
  NEW_QUEUE_CUTOFF,
  NEW_WAIT_WARNING_AFTER_DAYS,
} from "./config";
import { daysBetween } from "./dates";
import { seasonIndex } from "./season";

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

export const WAITING_FOR_SEASON = "Czeka na sezon: nowy kolor bez zamówień";
export const WAITING_OVERDUE = `Nowy kolor czeka na wyróżnienie od ponad ${NEW_WAIT_WARNING_AFTER_DAYS} dni`;

type Size = PromotionColour["sizes"][number];

/** Never highlighted and listed after the start of the queue, minus the backlog allowed at the start (spec §8). */
export const isNewColour = (colour: PromotionColour): boolean =>
  colour.highlight === null &&
  colour.createdOn !== null &&
  colour.createdOn >= NEW_QUEUE_CUTOFF;

const saturate = (value: number, half: number): number =>
  value / (value + half);

/** Has an active offer and pairs to sell. */
const isAvailable = (size: Size | undefined): boolean =>
  !!size && size.offerId !== null && size.pairs > 0;

const plural = (n: number, one: string, few: string, many: string): string => {
  if (n === 1) return one;
  const last = n % 10;
  const lastTwo = n % 100;
  return last >= 2 && last <= 4 && !(lastTwo >= 12 && lastTwo <= 14)
    ? few
    : many;
};

/** What is true of the whole colour, computed once per colour and date. */
export type ColourFacts = {
  availableSizes: number;
  /** 1 when the category is not in the sheet. */
  season: number;
  isNew: boolean;
  /** A new colour with no orders in a category out of season. */
  waitingForSeason: boolean;
  daysSinceCreated: number | null;
};

export const colourFacts = (
  colour: PromotionColour,
  date: string,
): ColourFacts => {
  const season = seasonIndex(colour.category, date);
  const isNew = isNewColour(colour);
  return {
    availableSizes: colour.sizes.filter(isAvailable).length,
    season: season ?? 1,
    isNew,
    waitingForSeason:
      isNew && colour.orders === 0 && (season ?? 1) < MIN_NEW_SEASON_INDEX,
    daysSinceCreated:
      colour.createdOn === null ? null : daysBetween(colour.createdOn, date),
  };
};

const neighbours = (colour: PromotionColour, index: number): number =>
  Number(isAvailable(colour.sizes[index - 1])) +
  Number(isAvailable(colour.sizes[index + 1]));

const unmetConditions = (
  colour: PromotionColour,
  index: number,
  facts: ColourFacts,
  date: string,
): string[] => {
  const unmet: string[] = [];
  const size = colour.sizes[index];
  if (size.pairs <= 0) unmet.push("brak par");
  if (size.highlighted) unmet.push("ta oferta jest już wyróżniona");
  if (facts.availableSizes < MIN_AVAILABLE_SIZES) {
    const n = facts.availableSizes;
    unmet.push(
      `w kolorze ${plural(n, "dostępny", "dostępne", "dostępnych")} tylko ${n} ${plural(n, "rozmiar", "rozmiary", "rozmiarów")}`,
    );
  }
  if (neighbours(colour, index) === 0) unmet.push("brak sąsiednich rozmiarów");
  const { highlight } = colour;
  if (
    highlight?.state === "ended" &&
    highlight.sales === 0 &&
    highlight.endedOn !== null
  ) {
    const left = COOLDOWN_DAYS - daysBetween(highlight.endedOn, date);
    if (left > 0) {
      unmet.push(
        `ostatnie wyróżnienie nic nie sprzedało, kolor wróci za ${left} ${plural(left, "dzień", "dni", "dni")}`,
      );
    }
  }
  return unmet;
};

/** Sales of the colour during its last highlight, weighted by how long ago it ended. */
const effectShare = (
  highlight: PromotionColour["highlight"],
  date: string,
): number => {
  if (!highlight || highlight.sales === null) return 0;
  let daysAgo = 0;
  if (highlight.state === "ended") {
    if (highlight.endedOn === null) return 0;
    daysAgo = Math.max(0, daysBetween(highlight.endedOn, date));
  }
  const { effectFullDays, effectZeroDays } = CURVES;
  const freshness = Math.min(
    1,
    Math.max(0, (effectZeroDays - daysAgo) / (effectZeroDays - effectFullDays)),
  );
  return saturate(highlight.sales, CURVES.effectHalf) * freshness;
};

const scoreSize = (
  colour: PromotionColour,
  index: number,
  facts: ColourFacts,
  date: string,
): OfferScore => {
  const size = colour.sizes[index];
  const share: Record<CriterionKey, () => number> = {
    orders: () => saturate(size.orders, CURVES.ordersHalf),
    effect: () => effectShare(colour.highlight, date),
    noActive: () => Number(colour.highlight?.state !== "running"),
    season: () =>
      Math.min(facts.season, CURVES.seasonFullIndex) / CURVES.seasonFullIndex,
    colourOrders: () => saturate(colour.orders, CURVES.colourOrdersHalf),
    pairs: () =>
      Math.max(
        0,
        (Math.min(size.pairs, CURVES.pairsFull) - 1) / (CURVES.pairsFull - 1),
      ),
    neighbours: () => Number(neighbours(colour, index) === 2),
    // Smoothed: a few visits with one order must not look like a 20% conversion.
    conversion: () =>
      Math.min(
        1,
        (colour.orders +
          CURVES.conversionPriorVisits * CURVES.averageConversion) /
          (colour.visits + CURVES.conversionPriorVisits) /
          (2 * CURVES.averageConversion),
      ),
    visits: () => saturate(size.visits, CURVES.visitsHalf),
    favourites: () => saturate(size.watchers, CURVES.favouritesHalf),
  };

  // A new colour has no highlight effect: its points are spread over the other criteria in proportion.
  const used = CRITERIA.filter((c) => !facts.isNew || c.key !== "effect");
  const scale = 100 / used.reduce((sum, c) => sum + c.max, 0);
  const criteria = used.map((c) => ({
    name: c.label,
    points: c.max * scale * share[c.key](),
    max: c.max * scale,
  }));
  const total = criteria.reduce((sum, c) => sum + c.points, 0);

  let waiting: OfferScore["waiting"] = null;
  if (facts.waitingForSeason) {
    waiting = { reason: "season", text: WAITING_FOR_SEASON };
  } else if (
    facts.isNew &&
    facts.daysSinceCreated !== null &&
    facts.daysSinceCreated > NEW_WAIT_WARNING_AFTER_DAYS
  ) {
    waiting = { reason: "overdue", text: WAITING_OVERDUE };
  }

  return {
    score: Math.max(1, Math.round(total)),
    criteria,
    unmet: unmetConditions(colour, index, facts, date),
    waiting,
  };
};

/** Null when the size has no active offer. */
export const scoreOffer = (
  colour: PromotionColour,
  size: string,
  date: string,
): OfferScore | null => {
  const index = colour.sizes.findIndex((s) => s.size === size);
  if (index < 0 || colour.sizes[index].offerId === null) return null;
  return scoreSize(colour, index, colourFacts(colour, date), date);
};

/** Scores of every size with an active offer, in the order of `colour.sizes`. */
export const scoreColour = (
  colour: PromotionColour,
  date: string,
): { size: Size & { offerId: string }; score: OfferScore }[] => {
  const facts = colourFacts(colour, date);
  const scores: { size: Size & { offerId: string }; score: OfferScore }[] = [];
  colour.sizes.forEach((size, index) => {
    if (size.offerId !== null) {
      scores.push({
        size: { ...size, offerId: size.offerId },
        score: scoreSize(colour, index, facts, date),
      });
    }
  });
  return scores;
};
