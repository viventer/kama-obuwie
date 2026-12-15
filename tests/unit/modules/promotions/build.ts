import { addDays } from "@/modules/promotions/rules/dates";
import type {
  ScoringColour,
  ScoringSize,
} from "@/modules/promotions/rules/score";

/** The day the rules run in tests. In December, so seasonal categories behave as in the reference sheet script. */
export const TODAY = "2026-12-11";

export const daysAgo = (days: number, from = TODAY): string =>
  addDays(from, -days);

export const size = (
  label: string,
  pairs: number,
  orders: number,
  visits: number,
  favourites: number,
): ScoringSize => ({
  offerId: label,
  size: label,
  pairs,
  orders,
  visits,
  favourites,
});

/** A category with no row in the popularity sheet: season index 1 on every date, so dates do not matter. */
export const NO_SEASON = { rootCategory: "obuwie damskie", name: "nieznane" };
export const BOOTS = { rootCategory: "obuwie damskie", name: "botki/kozaki" };
export const SANDALS = { rootCategory: "obuwie damskie", name: "sandały" };

/** Five sizes with pairs and some orders: a strong proven colour unless overridden. */
export const strongSizes = (orders = 1): ScoringSize[] =>
  ["37", "38", "39", "40", "41"].map((s) => size(s, 4, orders, 60, 4));

/** A proven colour that scores well. Offer ids are made unique per colour. */
export function colour(
  id: string,
  overrides: Partial<Omit<ScoringColour, "id">> = {},
): ScoringColour {
  const base: ScoringColour = {
    id,
    model: id,
    category: BOOTS,
    addedOn: daysAgo(90),
    highlight: { status: "ended", endedOn: daysAgo(40), sales: 3 },
    sizes: strongSizes(),
    ...overrides,
  };
  return {
    ...base,
    sizes: base.sizes.map((s) => ({ ...s, offerId: `${id}:${s.size}` })),
  };
}
