import { addDays } from "./dates";

// Every point value and threshold of the highlight rules (spec F7 §2). Tune the rules here, nowhere else.
// Dates are calendar dates in Europe/Warsaw, written as "YYYY-MM-DD".

/** The day the queue of new colours starts. Set it to the deployment day (implementation.md §8 p. 3). */
export const NEW_QUEUE_START = "2026-12-17";

/**
 * At the start, only colours listed in the last N days before NEW_QUEUE_START may be new (spec §8, "Przy wdrożeniu").
 * Older colours that were never highlighted are proven colours without points for the highlight effect.
 */
export const NEW_QUEUE_BACKLOG_DAYS = 30;
/** The oldest listing date of a colour that may be new. */
export const NEW_QUEUE_CUTOFF = addDays(
  NEW_QUEUE_START,
  -NEW_QUEUE_BACKLOG_DAYS,
);

/** Default number of proposals and the part of them reserved for new colours (spec §2.4). */
export const PROPOSAL_COUNT = 20;
export const NEW_SHARE = 0.6;

/** Proven colours scoring below this are never proposed, even when slots stay free (spec §2.4 p. 5). */
export const MIN_PROVEN_SCORE = 45;

/** A new colour with no orders and a season index below this waits for the season (spec §2.5). */
export const MIN_NEW_SEASON_INDEX = 0.3;

/** A colour whose last highlight sold nothing comes back after this many days (spec §2.1 p. 3). */
export const COOLDOWN_DAYS = 7;

/** New colours waiting longer than this go before the other new colours (spec §2.4 p. 3). */
export const NEW_PRIORITY_AFTER_DAYS = 14;

/** A new colour that could be highlighted but waits longer than this gets a warning (spec §2.5). */
export const NEW_WAIT_WARNING_AFTER_DAYS = 30;

/** A colour needs this many available sizes (spec §2.1 p. 2). */
export const MIN_AVAILABLE_SIZES = 3;

/** Maximum points per criterion, in the order of the breakdown. They add up to 100 (spec §2.2). */
export const CRITERIA = [
  { key: "orders", label: "Zamówienia tej oferty", max: 16 },
  { key: "effect", label: "Efekt wcześniejszego wyróżnienia", max: 15 },
  {
    key: "noActive",
    label: "Brak trwającego wyróżnienia w kolorze",
    max: 12,
  },
  { key: "season", label: "Sezon", max: 12 },
  { key: "colourOrders", label: "Zamówienia całego koloru", max: 9 },
  { key: "pairs", label: "Dostępne pary", max: 9 },
  { key: "neighbours", label: "Oba sąsiednie rozmiary", max: 9 },
  { key: "conversion", label: "Konwersja koloru", max: 9 },
  { key: "visits", label: "Wizyty", max: 6 },
  { key: "favourites", label: "Ulubione", max: 3 },
] as const;

export type CriterionKey = (typeof CRITERIA)[number]["key"];

/**
 * Shape of each criterion. `half` is the value that earns half of the points: n / (n + half).
 */
export const CURVES = {
  /** 1 order = 10 of 16 points. */
  ordersHalf: 0.6,
  /** Sales of the colour during the highlight: 1 = 7.5 of 15 points. */
  effectHalf: 1,
  /** The effect counts in full this many days after the highlight ended, then falls to zero at effectZeroDays. */
  effectFullDays: 30,
  effectZeroDays: 90,
  /** Orders of the whole colour. */
  colourOrdersHalf: 2,
  /** 1 pair = 0 points, this many pairs or more = all points. */
  pairsFull: 6,
  /** Season index at which the season criterion gives all points (1 = average month). */
  seasonFullIndex: 2,
  /** Conversion is smoothed with this many visits at the average conversion, so few visits do not inflate it. */
  conversionPriorVisits: 100,
  averageConversion: 0.015,
  visitsHalf: 60,
  favouritesHalf: 4,
} as const;
