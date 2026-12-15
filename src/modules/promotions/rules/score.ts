import {
  COOLDOWN_DAYS,
  CRITERIA,
  type CriterionKey,
  CURVES,
  MIN_AVAILABLE_SIZES,
  MIN_NEW_SEASON_INDEX,
  NEW_QUEUE_BACKLOG_DAYS,
  NEW_QUEUE_START,
  NEW_WAIT_WARNING_AFTER_DAYS,
} from "./config";
import { addDays, daysBetween } from "./dates";
import { seasonIndex } from "./season";

// Input of the rules: the part of a colour the rules read. Dates are "YYYY-MM-DD" in Europe/Warsaw.
// `sizes` is the whole size run of the model in order, also sizes with no pairs, so that neighbours are found
// in the model's list (double sizes such as "34-35" are one entry).
export type ScoringSize = {
  offerId: string;
  size: string;
  pairs: number;
  orders: number;
  visits: number;
  favourites: number;
};

export type ScoringHighlight =
  | { status: "never" }
  | { status: "active"; size: string; sales: number | null }
  | { status: "ended"; endedOn: string | null; sales: number | null };

export type ScoringColour = {
  id: string;
  model: string;
  category: { rootCategory: string; name: string };
  addedOn: string;
  highlight: ScoringHighlight;
  sizes: ScoringSize[];
};

export type UnmetCondition = {
  code:
    | "no-pairs"
    | "already-highlighted"
    | "few-sizes"
    | "no-neighbour"
    | "cooldown";
  /** Polish reason, shown after "Nie spełnia warunków: ". */
  text: string;
};

export type ScorePoints = {
  key: CriterionKey;
  label: string;
  points: number;
  /** Maximum of the criterion after scaling, so a new colour's maxima add up to 100 as well. */
  max: number;
};

export type OfferScore = {
  offerId: string;
  size: string;
  /** 1 to 100. */
  score: number;
  /** Never highlighted and in the queue of new colours. New colours have no points for the highlight effect. */
  isNew: boolean;
  points: ScorePoints[];
  /** Mandatory conditions that are not met. An offer is proposed only when this is empty. */
  unmet: UnmetCondition[];
  /** Why a new colour waits for the season, or null. */
  waiting: string | null;
  warnings: string[];
  seasonIndex: number;
};

export const WAITING_FOR_SEASON = "Czeka na sezon: nowy kolor bez zamówień";

const NEW_QUEUE_CUTOFF = addDays(NEW_QUEUE_START, -NEW_QUEUE_BACKLOG_DAYS);

const saturate = (value: number, half: number): number =>
  value / (value + half);

const isAvailable = (size: ScoringSize | undefined): boolean =>
  !!size && size.pairs > 0;

const plural = (n: number, one: string, few: string, many: string): string => {
  if (n === 1) return one;
  const last = n % 10;
  const lastTwo = n % 100;
  return last >= 2 && last <= 4 && !(lastTwo >= 12 && lastTwo <= 14)
    ? few
    : many;
};

/** The facts about the whole colour, computed once per colour and date. */
type ColourFacts = {
  orders: number;
  visits: number;
  availableSizes: number;
  season: { index: number; assigned: boolean };
  isNew: boolean;
  waiting: boolean;
  daysSinceAdded: number;
};

const colourFacts = (colour: ScoringColour, date: string): ColourFacts => {
  let orders = 0;
  let visits = 0;
  let availableSizes = 0;
  for (const size of colour.sizes) {
    orders += size.orders;
    visits += size.visits;
    if (isAvailable(size)) availableSizes++;
  }
  const season = seasonIndex(colour.category, date);
  const isNew =
    colour.highlight.status === "never" && colour.addedOn >= NEW_QUEUE_CUTOFF;
  return {
    orders,
    visits,
    availableSizes,
    season,
    isNew,
    waiting: isNew && orders === 0 && season.index < MIN_NEW_SEASON_INDEX,
    daysSinceAdded: daysBetween(colour.addedOn, date),
  };
};

const neighbourCount = (colour: ScoringColour, index: number): number =>
  Number(isAvailable(colour.sizes[index - 1])) +
  Number(isAvailable(colour.sizes[index + 1]));

const unmetConditions = (
  colour: ScoringColour,
  index: number,
  facts: ColourFacts,
  date: string,
): UnmetCondition[] => {
  const size = colour.sizes[index];
  const unmet: UnmetCondition[] = [];
  if (!isAvailable(size)) {
    unmet.push({ code: "no-pairs", text: "brak par" });
  }
  if (
    colour.highlight.status === "active" &&
    colour.highlight.size === size.size
  ) {
    unmet.push({
      code: "already-highlighted",
      text: "ta oferta jest już wyróżniona",
    });
  }
  if (facts.availableSizes < MIN_AVAILABLE_SIZES) {
    const n = facts.availableSizes;
    unmet.push({
      code: "few-sizes",
      text: `w kolorze ${plural(n, "dostępny", "dostępne", "dostępnych")} tylko ${n} ${plural(n, "rozmiar", "rozmiary", "rozmiarów")}`,
    });
  }
  if (neighbourCount(colour, index) === 0) {
    unmet.push({ code: "no-neighbour", text: "brak sąsiednich rozmiarów" });
  }
  const { highlight } = colour;
  if (
    highlight.status === "ended" &&
    highlight.sales === 0 &&
    highlight.endedOn !== null
  ) {
    const left = COOLDOWN_DAYS - daysBetween(highlight.endedOn, date);
    if (left > 0) {
      unmet.push({
        code: "cooldown",
        text: `ostatnie wyróżnienie nic nie sprzedało, kolor wróci za ${left} ${plural(left, "dzień", "dni", "dni")}`,
      });
    }
  }
  return unmet;
};

/** Sales of the colour during its last highlight, weighted by how long ago it ended. */
const effectShare = (highlight: ScoringHighlight, date: string): number => {
  if (highlight.status === "never" || highlight.sales === null) return 0;
  const daysAgo =
    highlight.status === "active"
      ? 0
      : highlight.endedOn === null
        ? null
        : Math.max(0, daysBetween(highlight.endedOn, date));
  if (daysAgo === null) return 0;
  const { effectFullDays, effectZeroDays } = CURVES;
  const freshness = Math.min(
    1,
    Math.max(0, (effectZeroDays - daysAgo) / (effectZeroDays - effectFullDays)),
  );
  return saturate(highlight.sales, CURVES.effectHalf) * freshness;
};

const scoreSize = (
  colour: ScoringColour,
  index: number,
  facts: ColourFacts,
  date: string,
): OfferScore => {
  const size = colour.sizes[index];
  const share: Record<CriterionKey, () => number> = {
    orders: () => saturate(size.orders, CURVES.ordersHalf),
    effect: () => effectShare(colour.highlight, date),
    noActive: () => Number(colour.highlight.status !== "active"),
    season: () =>
      Math.min(facts.season.index, CURVES.seasonFullIndex) /
      CURVES.seasonFullIndex,
    colourOrders: () => saturate(facts.orders, CURVES.colourOrdersHalf),
    pairs: () =>
      Math.max(
        0,
        (Math.min(size.pairs, CURVES.pairsFull) - 1) / (CURVES.pairsFull - 1),
      ),
    neighbours: () => Number(neighbourCount(colour, index) === 2),
    // Smoothed: a few visits with one order must not look like a 20% conversion.
    conversion: () =>
      Math.min(
        1,
        (facts.orders +
          CURVES.conversionPriorVisits * CURVES.averageConversion) /
          (facts.visits + CURVES.conversionPriorVisits) /
          (2 * CURVES.averageConversion),
      ),
    visits: () => saturate(size.visits, CURVES.visitsHalf),
    favourites: () => saturate(size.favourites, CURVES.favouritesHalf),
  };

  // A new colour has no highlight effect: its points are spread over the other criteria in proportion.
  const used = CRITERIA.filter((c) => !facts.isNew || c.key !== "effect");
  const scale = 100 / used.reduce((sum, c) => sum + c.max, 0);
  const points = used.map((c) => ({
    key: c.key,
    label: c.label,
    points: c.max * scale * share[c.key](),
    max: c.max * scale,
  }));
  const total = points.reduce((sum, p) => sum + p.points, 0);

  const warnings: string[] = [];
  if (!facts.season.assigned) {
    warnings.push(
      `Kategoria „${colour.category.name}” nie ma przypisanego sezonu, przyjęto wskaźnik 1.`,
    );
  }
  if (
    facts.isNew &&
    !facts.waiting &&
    facts.daysSinceAdded > NEW_WAIT_WARNING_AFTER_DAYS
  ) {
    warnings.push(
      `Nowy kolor czeka na wyróżnienie od ponad ${NEW_WAIT_WARNING_AFTER_DAYS} dni.`,
    );
  }

  return {
    offerId: size.offerId,
    size: size.size,
    score: Math.max(1, Math.round(total)),
    isNew: facts.isNew,
    points,
    unmet: unmetConditions(colour, index, facts, date),
    waiting: facts.waiting ? WAITING_FOR_SEASON : null,
    warnings,
    seasonIndex: facts.season.index,
  };
};

/** Scores every size of the colour that has pairs, in the order of `colour.sizes`. */
export const scoreColour = (
  colour: ScoringColour,
  date: string,
): OfferScore[] => {
  const facts = colourFacts(colour, date);
  const scores: OfferScore[] = [];
  colour.sizes.forEach((size, index) => {
    if (isAvailable(size)) scores.push(scoreSize(colour, index, facts, date));
  });
  return scores;
};

/** Score of one size. Throws when the colour has no such size. */
export const scoreOffer = (
  colour: ScoringColour,
  size: string,
  date: string,
): OfferScore => {
  const index = colour.sizes.findIndex((s) => s.size === size);
  if (index < 0) throw new Error(`Colour ${colour.id} has no size ${size}`);
  return scoreSize(colour, index, colourFacts(colour, date), date);
};
