/**
 * The choice of the person who picks the highlights, as pure transitions. What the list shows as chosen and what the
 * confirmation sends and charges for come from the same function, `chosenOffers`.
 */

import type { PromotionColour, PromotionOffer } from "../schemas";
import {
  isBusy,
  isHighlighted,
  type OfferStates,
  type SelectedOffer,
} from "./contract";

export type OfferWithId = PromotionOffer & { offerId: string };

/**
 * What the person did with one colour. `sizes` are remembered also when `checked` is false, so a checked box comes
 * back with the same size. An entry exists once a colour was proposed or touched: a colour without one is not chosen.
 */
export type Choice = {
  sizes: string[];
  checked: boolean;
  /** "Kilka rozmiarów": more than one size of the colour may be chosen. */
  multiple: boolean;
  /** Added from a proposal and not touched by the person since. New data from Allegro replaces such entries. */
  auto: boolean;
};

/** By colour id. */
export type Choices = ReadonlyMap<string, Choice>;

/** Offers of the colour that may be chosen now: active, not busy in a background action, not highlighted. */
export function selectableOffers(
  colour: PromotionColour,
  states: OfferStates | undefined,
): OfferWithId[] {
  const offers: OfferWithId[] = [];
  for (const size of colour.sizes) {
    if (size.offerId === null) continue;
    const state = states?.get(size.offerId);
    if (isBusy(state) || isHighlighted(size, state)) continue;
    offers.push({ ...size, offerId: size.offerId });
  }
  return offers;
}

/** The offers of the colour that are chosen, in the order of the sizes. Nothing when the box is not checked. */
export function chosenOffers(
  colour: PromotionColour,
  choice: Choice | undefined,
  states: OfferStates | undefined,
): OfferWithId[] {
  if (!choice?.checked) return [];
  return selectableOffers(colour, states).filter((offer) =>
    choice.sizes.includes(offer.size),
  );
}

/** Every chosen offer, colours in the given order. */
export function selectedOffers(
  colours: readonly PromotionColour[],
  choices: Choices,
  states: OfferStates,
): SelectedOffer[] {
  const selected: SelectedOffer[] = [];
  for (const colour of colours) {
    const choice = choices.get(colour.id);
    if (!choice?.checked) continue;
    for (const offer of chosenOffers(colour, choice, states)) {
      selected.push({ colour, offer });
    }
  }
  return selected;
}

const sizeOrder = (colour: PromotionColour, sizes: string[]): string[] =>
  colour.sizes.map((s) => s.size).filter((size) => sizes.includes(size));

const set = (choices: Choices, colourId: string, choice: Choice): Choices =>
  new Map(choices).set(colourId, choice);

/** Proposed offers of colours that have no entry yet are chosen. A colour the person already touched stays as it is. */
export function withProposals(
  choices: Choices,
  proposals: { colourId: string; size: string }[],
): Choices {
  let next = choices;
  for (const { colourId, size } of proposals) {
    if (next.has(colourId)) continue;
    next = set(next, colourId, {
      sizes: [size],
      checked: true,
      multiple: false,
      auto: true,
    });
  }
  return next;
}

/**
 * The page was read again. The same `fetchedAt` is the same data (an action ended, a refresh polled): the choice stays.
 * New data brings new proposals: the entries added automatically and never touched are replaced by them, the touched
 * ones (checked, unchecked, another size) stay.
 */
export function afterRead(
  choices: Choices,
  previousFetchedAt: string | undefined,
  fetchedAt: string | undefined,
  proposals: { colourId: string; size: string }[],
): Choices {
  if (previousFetchedAt === fetchedAt) return choices;
  const touched = new Map<string, Choice>();
  for (const [id, choice] of choices) if (!choice.auto) touched.set(id, choice);
  return withProposals(touched, proposals);
}

/**
 * The checkbox, the photo and the name of a colour. `fallbackSize` is the size to choose when the colour has none
 * remembered that can still be chosen.
 */
export function toggled(
  choices: Choices,
  colour: PromotionColour,
  states: OfferStates | undefined,
  fallbackSize: string | undefined,
): Choices {
  const choice = choices.get(colour.id);
  if (choice && chosenOffers(colour, choice, states).length > 0) {
    return set(choices, colour.id, { ...choice, checked: false, auto: false });
  }
  const free = selectableOffers(colour, states).map((o) => o.size);
  const remembered = choice?.sizes.filter((size) => free.includes(size)) ?? [];
  const sizes =
    remembered.length > 0
      ? remembered
      : fallbackSize && free.includes(fallbackSize)
        ? [fallbackSize]
        : [];
  if (sizes.length === 0) return choices;
  return set(choices, colour.id, {
    sizes,
    checked: true,
    multiple: choice?.multiple ?? false,
    auto: false,
  });
}

/** A click on a size of the grid. */
export function sizeClicked(
  choices: Choices,
  colour: PromotionColour,
  size: string,
  states: OfferStates | undefined,
): Choices {
  const choice = choices.get(colour.id);
  const chosen = chosenOffers(colour, choice, states).map((o) => o.size);
  if (!choice || chosen.length === 0) {
    return set(choices, colour.id, {
      sizes: [size],
      checked: true,
      multiple: false,
      auto: false,
    });
  }
  if (choice.multiple) {
    if (!chosen.includes(size)) {
      return set(choices, colour.id, {
        ...choice,
        auto: false,
        sizes: sizeOrder(colour, [...chosen, size]),
      });
    }
    const left = chosen.filter((s) => s !== size);
    return set(
      choices,
      colour.id,
      left.length === 0
        ? { ...choice, sizes: chosen, checked: false, auto: false }
        : { ...choice, sizes: left, auto: false },
    );
  }
  return set(
    choices,
    colour.id,
    chosen.length === 1 && chosen[0] === size
      ? { ...choice, checked: false, auto: false }
      : { ...choice, sizes: [size], auto: false },
  );
}

/** The switch "Kilka rozmiarów". Switching it off keeps the size with the highest `rank`. */
export function multipleSet(
  choices: Choices,
  colour: PromotionColour,
  multiple: boolean,
  states: OfferStates | undefined,
  rank: (size: string) => number,
): Choices {
  const choice = choices.get(colour.id);
  if (!choice) return choices;
  if (multiple)
    return set(choices, colour.id, { ...choice, multiple, auto: false });
  const chosen = chosenOffers(colour, choice, states).map((o) => o.size);
  // One size stays, also when the other one is busy now (it would come back as a second size when it frees up).
  const pool = chosen.length > 0 ? chosen : choice.sizes;
  const kept =
    pool.length > 1
      ? [pool.reduce((best, size) => (rank(size) > rank(best) ? size : best))]
      : pool;
  return set(choices, colour.id, {
    ...choice,
    multiple,
    sizes: kept,
    auto: false,
  });
}

/** Offers dropped from the choice: removed in the confirmation, or sent to a background action. */
export function without(
  choices: Choices,
  removed: { colourId: string; size: string }[],
): Choices {
  let next = choices;
  for (const { colourId, size } of removed) {
    const choice = next.get(colourId);
    if (!choice?.sizes.includes(size)) continue;
    next = set(
      next,
      colourId,
      choice.sizes.length > 1
        ? {
            ...choice,
            sizes: choice.sizes.filter((s) => s !== size),
            auto: false,
          }
        : { ...choice, checked: false, auto: false },
    );
  }
  return next;
}
