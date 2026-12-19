// Every point value and threshold of the highlight rules (spec F7 §2). Tune the rules here, nowhere else.
// Dates are calendar dates in Europe/Warsaw, written as "YYYY-MM-DD".

/** Calendar days including today, in Europe/Warsaw (spec §2.5). */
export const NEW_COLOUR_DAYS = 7;

/** Default number of proposals and the part of them reserved for new colours (spec §2.4). */
export const PROPOSAL_COUNT = 20;
export const NEW_SHARE = 0.6;

/** Proven colours scoring below this are never proposed, even when slots stay free (spec §2.4 p. 5). */
export const MIN_PROVEN_SCORE = 45;

/** A new colour with no orders and a season index below this waits for the season (spec §2.5). */
export const MIN_NEW_SEASON_INDEX = 0.3;

/** A colour whose last highlight sold nothing comes back after this many days (spec §2.1 p. 3). */
export const COOLDOWN_DAYS = 7;

/** A colour needs this many available sizes (spec §2.1 p. 2). */
export const MIN_AVAILABLE_SIZES = 3;
export const SECOND_HIGHLIGHT_MIN_SIZES = 5;
export const MIN_SIZES_BETWEEN_HIGHLIGHTS = 2;
export const MAX_ACTIVE_HIGHLIGHTS = 2;

/** Inclusive lower bounds for each successive point. */
export const VISIT_THRESHOLDS = [3, 8, 15, 26, 41, 71];
export const FAVOURITE_THRESHOLDS = [1, 3, 6];

/** Each index threshold earns a quarter of the maximum. Peak takes precedence. */
export const SEASON_THRESHOLDS = [0.2, 0.6, 1.15];
export const SEASON_PEAK = 0.8;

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
  pairsFull: 3,
  /** Conversion is smoothed with this many visits at the average conversion, so few visits do not inflate it. */
  conversionPriorVisits: 100,
  averageConversion: 0.015,
} as const;
