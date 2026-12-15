import {
  isNewColour,
  type OfferScore,
  scoreColour,
} from "@/modules/promotions/rules/score";
import type { PromotionColour } from "@/modules/promotions/schemas";
import type { ItemState } from "@/server/background-actions/types";
import { isBusy, isHighlighted, type OfferStates } from "../contract";
import {
  type Choice,
  chosenOffers,
  type OfferWithId,
  selectableOffers,
} from "../selection";

/** One size with an active offer and its score. */
export type ScoredOffer = { offer: OfferWithId; score: OfferScore };

/** A colour with everything that is computed once per set of data: the scores of its offers. */
export type ColourModel = {
  colour: PromotionColour;
  /** Sizes with an active offer, in the order of the sizes. Never empty: colours without one are not listed. */
  scored: ScoredOffer[];
  /** Never highlighted and in the queue of new colours. */
  isNew: boolean;
};

/** Scores every colour once. The result is replaced only when the data of the page is. */
export function buildModels(
  colours: readonly PromotionColour[],
  date: string,
): ColourModel[] {
  const models: ColourModel[] = [];
  for (const colour of colours) {
    const scored = scoreColour(colour, date).map(({ size, score }) => ({
      offer: size,
      score,
    }));
    if (scored.length === 0) continue;
    models.push({ colour, scored, isNew: isNewColour(colour) });
  }
  return models;
}

// ---------- Filter and sort of the list ----------

/** What the "Pozostałe oferty" headers sort by. Fields of the offer are taken from the best offer of the colour. */
export type SortField =
  | "date"
  | "orders"
  | "pairs"
  | "visits"
  | "watchers"
  | "score"
  | "colourOrders"
  | "conversion"
  | "highlight";

export type Sort = { field: SortField; ascending: boolean };

export const DEFAULT_SORT: Sort = { field: "date", ascending: false };

const offerValue: Partial<Record<SortField, (o: ScoredOffer) => number>> = {
  orders: (o) => o.offer.orders,
  pairs: (o) => o.offer.pairs,
  visits: (o) => o.offer.visits,
  watchers: (o) => o.offer.watchers,
  score: (o) => o.score.score,
};

const colourValue: Partial<Record<SortField, (m: ColourModel) => number>> = {
  date: (m) => (m.colour.createdOn ? Date.parse(m.colour.createdOn) : 0),
  colourOrders: (m) => m.colour.orders,
  conversion: (m) =>
    m.colour.visits === 0 ? 0 : m.colour.orders / m.colour.visits,
  highlight: (m) => {
    const { highlight } = m.colour;
    return highlight?.sales ?? -1;
  },
};

/** A colour meets the minimum when at least one of its offers has that many orders. */
export const meetsMinimum = (model: ColourModel, minimum: number): boolean =>
  model.scored.some((s) => s.offer.orders >= minimum);

const isFree = (
  offer: OfferWithId,
  states: OfferStates | undefined,
): boolean => {
  const state = states?.get(offer.offerId);
  return !isBusy(state) && !isHighlighted(offer, state);
};

/**
 * The offer that stands for a colour nobody has chosen from: the best by the sorted field, then by the score. Offers
 * that can still be chosen and meet the minimum come first.
 */
export function bestOffer(
  model: ColourModel,
  states: OfferStates | undefined,
  minimum: number,
  field: SortField,
): ScoredOffer {
  const free = model.scored.filter((s) => isFree(s.offer, states));
  const pool = free.length > 0 ? free : model.scored;
  const meeting = pool.filter((s) => s.offer.orders >= minimum);
  const value = offerValue[field] ?? offerValue.score;
  return [...(meeting.length > 0 ? meeting : pool)].sort(
    (a, b) =>
      (value?.(b) ?? 0) - (value?.(a) ?? 0) || b.score.score - a.score.score,
  )[0];
}

/** Orders the colours of "Pozostałe oferty". The colour is compared by the best offer unless the field is its own. */
export function sortModels(
  models: ColourModel[],
  sort: Sort,
  minimum: number,
  statesOf: (colourId: string) => OfferStates | undefined,
): ColourModel[] {
  const value = colourValue[sort.field];
  const keyed = models.map((model) => {
    const best = bestOffer(
      model,
      statesOf(model.colour.id),
      minimum,
      sort.field,
    );
    return {
      model,
      key: value ? value(model) : (offerValue[sort.field]?.(best) ?? 0),
      score: best.score.score,
    };
  });
  const sign = sort.ascending ? 1 : -1;
  keyed.sort((a, b) => sign * (a.key - b.key) || b.score - a.score);
  return keyed.map((entry) => entry.model);
}

// ---------- One row ----------

/** What kind of mark a size has in the grid. */
export type SizeMark = "free" | "highlighted" | "busy";

export type RowOffer = ScoredOffer & {
  mark: SizeMark;
  state: ItemState | undefined;
};

export type RowView = {
  /** The sizes in the block "Wybrana oferta": one, or several with "Kilka rozmiarów". */
  shown: RowOffer[];
  /** All sizes of the colour with an offer, for the grid. */
  all: RowOffer[];
  /** Ids of the chosen offers: exactly what is in the selection. */
  chosen: ReadonlySet<string>;
  /** Every shown offer is highlighted or busy, so the colour cannot be chosen from this row. */
  blocked: boolean;
  /** The size that a click on the checkbox chooses when nothing is remembered. */
  fallbackSize: string | undefined;
};

/** Which sizes the row shows and which are chosen. Mirrors the rules of the mockup: chosen, remembered, proposed, in action, best. */
export function rowView(
  model: ColourModel,
  choice: Choice | undefined,
  states: OfferStates | undefined,
  bestSize: () => ScoredOffer,
  /** The size the page proposes for this colour, when it does. Shown until the person picks another. */
  proposedSize?: string,
): RowView {
  const { colour } = model;
  const all = model.scored.map((s): RowOffer => {
    const state = states?.get(s.offer.offerId);
    const mark: SizeMark = isHighlighted(s.offer, state)
      ? "highlighted"
      : isBusy(state)
        ? "busy"
        : "free";
    return { ...s, mark, state };
  });
  const chosenIds = new Set(
    chosenOffers(colour, choice, states).map((o) => o.offerId),
  );
  const free = new Set(selectableOffers(colour, states).map((o) => o.size));

  let shown = all.filter((s) => chosenIds.has(s.offer.offerId));
  if (shown.length === 0 && choice) {
    shown = all.filter(
      (s) => choice.sizes.includes(s.offer.size) && free.has(s.offer.size),
    );
  }
  if (shown.length === 0 && proposedSize !== undefined) {
    shown = all.filter(
      (s) => s.offer.size === proposedSize && s.mark === "free",
    );
  }
  if (shown.length === 0) shown = all.filter((s) => s.state !== undefined);
  if (shown.length === 0 && choice) {
    shown = all.filter((s) => choice.sizes.includes(s.offer.size));
  }
  if (shown.length === 0) {
    const best = bestSize().offer.offerId;
    shown = all.filter((s) => s.offer.offerId === best);
  }
  if (shown.length === 0) shown = all.slice(0, 1);

  return {
    shown,
    all,
    chosen: chosenIds,
    blocked: shown.every((s) => s.mark !== "free"),
    fallbackSize: shown.find((s) => s.mark === "free")?.offer.size,
  };
}

/** "Nie spełnia warunków: …" and the wait of a new colour, ready to show. Highlighted and busy sizes show their state. */
export function reasons(offer: RowOffer, proposed: boolean): string[] {
  if (offer.mark !== "free") return [];
  const { unmet, waiting } = offer.score;
  const texts: string[] = [];
  if (unmet.length > 0) texts.push(`Nie spełnia warunków: ${unmet.join("; ")}`);
  if (waiting && !(waiting.reason === "overdue" && proposed)) {
    texts.push(waiting.text);
  }
  return texts;
}
