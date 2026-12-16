import { addDays } from "@/modules/promotions/rules/dates";
import { scoreOffer } from "@/modules/promotions/rules/score";
import type { PromotionColour } from "@/modules/promotions/schemas";

type Category = NonNullable<PromotionColour["category"]>;
type Offer = PromotionColour["sizes"][number];

/** The day the rules run in tests. In December, so seasonal categories behave as in the reference sheet script. */
export const TODAY = "2026-12-11";

export const daysAgo = (days: number, from = TODAY): string =>
  addDays(from, -days);

/** An offer of one size. Its id is set by `colour`. */
export const size = (
  label: string,
  pairs: number,
  orders: number,
  visits: number,
  watchers: number,
): Offer => ({
  offerId: label,
  size: label,
  pairs,
  orders,
  visits,
  watchers,
  highlighted: false,
});

/** A category with no row in the popularity sheet: season index 1 on every date, so dates do not matter. */
export const NO_SEASON: Category = {
  rootCategory: "obuwie damskie",
  name: "nieznane",
};
export const BOOTS: Category = {
  rootCategory: "obuwie damskie",
  name: "botki/kozaki",
};
export const SANDALS: Category = {
  rootCategory: "obuwie damskie",
  name: "sandały",
};

/** Five sizes with pairs and some orders: a strong proven colour unless overridden. */
export const strongSizes = (orders = 1): Offer[] =>
  ["37", "38", "39", "40", "41"].map((s) => size(s, 4, orders, 60, 4));

const sum = (sizes: Offer[], field: "orders" | "visits"): number =>
  sizes.reduce((total, s) => total + s[field], 0);

/** A proven colour that scores well. Offer ids are `<colour id>:<size>`; orders and visits are the sums of the sizes. */
export function colour(
  id: string,
  overrides: Partial<Omit<PromotionColour, "id">> = {},
): PromotionColour {
  const sizes = overrides.sizes ?? strongSizes();
  return {
    id,
    model: id,
    name: id,
    colour: "czarny",
    imageUrl: null,
    category: BOOTS,
    createdOn: daysAgo(90),
    orders: sum(sizes, "orders"),
    visits: sum(sizes, "visits"),
    highlight: { state: "ended", endedOn: daysAgo(40), sales: 3 },
    ...overrides,
    sizes: sizes.map((s) => ({
      ...s,
      offerId: s.offerId === null ? null : `${id}:${s.size}`,
    })),
  };
}

/** The score of a size that has an offer. */
export function score(c: PromotionColour, label: string, date = TODAY) {
  const result = scoreOffer(c, label, date);
  if (!result) throw new Error(`No offer for ${c.id} ${label}`);
  return result;
}

/** The id of the colour an offer id made by `colour` belongs to. */
export const colourOf = (offerId: string): string =>
  offerId.slice(0, offerId.lastIndexOf(":"));
