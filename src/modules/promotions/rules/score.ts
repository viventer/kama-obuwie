import type { PromotionColour } from "../schemas";
import {
  COOLDOWN_DAYS,
  CRITERIA,
  type CriterionKey,
  CURVES,
  FAVOURITE_THRESHOLDS,
  MAX_ACTIVE_HIGHLIGHTS,
  MIN_AVAILABLE_SIZES,
  MIN_NEW_SEASON_INDEX,
  MIN_SIZES_BETWEEN_HIGHLIGHTS,
  NEW_COLOUR_DAYS,
  SECOND_HIGHLIGHT_MIN_SIZES,
  VISIT_THRESHOLDS,
} from "./config";
import { daysBetween } from "./dates";
import { seasonFor } from "./season";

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
  waiting: { reason: "season"; text: string } | null;
};

export const WAITING_FOR_SEASON = "Czeka na sezon: nowy kolor bez zamówień";

type Size = PromotionColour["sizes"][number];

/** The creation date counts as day one. */
export const isNewColour = (colour: PromotionColour, date: string): boolean => {
  if (colour.highlight !== null || colour.createdOn === null) return false;
  const age = daysBetween(colour.createdOn, date);
  return age >= 0 && age < NEW_COLOUR_DAYS;
};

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
  seasonShare: number;
  highlightedIndices: number[];
  isNew: boolean;
  /** A new colour with no orders in a category out of season. */
  waitingForSeason: boolean;
};

export const colourFacts = (
  colour: PromotionColour,
  date: string,
): ColourFacts => {
  const season = seasonFor(colour.category, date);
  const isNew = isNewColour(colour, date);
  return {
    availableSizes: colour.sizes.filter(isAvailable).length,
    seasonShare: season?.share ?? 0.5,
    highlightedIndices: colour.sizes.flatMap((s, i) =>
      s.highlighted ? [i] : [],
    ),
    isNew,
    waitingForSeason:
      isNew &&
      colour.orders === 0 &&
      (season?.index ?? 1) < MIN_NEW_SEASON_INDEX,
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
  const count = neighbours(colour, index);
  if (count === 0) unmet.push("brak sąsiednich rozmiarów");
  else if (facts.availableSizes === 3 && count !== 2) {
    unmet.push("przy 3 rozmiarach dostępne muszą być oba sąsiednie rozmiary");
  } else if (facts.availableSizes === 4 && count === 1) {
    const direction = isAvailable(colour.sizes[index - 1]) ? -1 : 1;
    if (!isAvailable(colour.sizes[index + 2 * direction])) {
      unmet.push(
        "rozmiar nie należy do grupy 3 kolejnych dostępnych rozmiarów",
      );
    }
  }

  const active = facts.highlightedIndices;
  if (active.length >= MAX_ACTIVE_HIGHLIGHTS) {
    unmet.push("w kolorze trwają już co najmniej 2 wyróżnienia");
  } else if (active.length === 1 && !size.highlighted) {
    if (facts.availableSizes < SECOND_HIGHLIGHT_MIN_SIZES) {
      unmet.push(
        "drugie wyróżnienie wymaga co najmniej 5 dostępnych rozmiarów",
      );
    }
    if (Math.abs(active[0] - index) <= MIN_SIZES_BETWEEN_HIGHLIGHTS) {
      unmet.push("między wyróżnieniami muszą być co najmniej 2 rozmiary");
    }
  }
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

const stepShare = (value: number, thresholds: number[]): number =>
  thresholds.filter((min) => value >= min).length / thresholds.length;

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
    season: () => facts.seasonShare,
    colourOrders: () => saturate(colour.orders, CURVES.colourOrdersHalf),
    pairs: () => Math.min(size.pairs / CURVES.pairsFull, 1),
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
    visits: () => stepShare(size.visits, VISIT_THRESHOLDS),
    favourites: () => stepShare(size.watchers, FAVOURITE_THRESHOLDS),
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

  return {
    score: Math.max(1, Math.round(total)),
    criteria,
    unmet: unmetConditions(colour, index, facts, date),
    waiting: facts.waitingForSeason
      ? { reason: "season", text: WAITING_FOR_SEASON }
      : null,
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
