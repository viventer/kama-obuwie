/** What the list (`components/list`) and the confirmation with the state of actions (`components/action`) share. */

import type { ItemState } from "@/server/background-actions/types";
import type { PromotionColour, PromotionOffer } from "../schemas";

/** One chosen offer. Its score and warnings come from `scoreOffer(colour, offer.size, date)`. */
export type SelectedOffer = {
  colour: PromotionColour;
  offer: PromotionOffer & { offerId: string };
};

/**
 * Allegro offer id → the state of the offer in its last background action. Absent: no action. An offer that has
 * finished stays here only when that happened while the page was open, until the page data shows the result.
 */
export type OfferStates = ReadonlyMap<string, ItemState>;

/** The offer is busy: marked in the list and impossible to choose. F9 would refuse it in a second action. */
export function isBusy(state: ItemState | undefined): boolean {
  return (
    state === "waiting" ||
    state === "running" ||
    state === "retrying" ||
    state === "needs_check"
  );
}

/** The highlight is on: in the page data, or switched on a moment ago. Such an offer cannot be chosen either. */
export function isHighlighted(
  offer: PromotionOffer,
  state: ItemState | undefined,
): boolean {
  return offer.highlighted || state === "succeeded" || state === "warning";
}

/** Result of `useHighlightActions`. */
export type HighlightActions = {
  offerStates: OfferStates;
  /** Marks offers sent a moment ago as waiting, before the first read of the actions brings them. */
  markStarted(offerIds: string[]): void;
};

export type ConfirmHighlightsDialogProps = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  selected: SelectedOffer[];
  /** `PromotionView.date`, for the rules and the end of the highlight. */
  date: string;
  /** The offers removed in the window, once, when it closes in any way: they are no longer chosen. */
  onRemoved: (offerIds: string[]) => void;
  /** The action has started with these offers: they leave the selection and become busy. */
  onStarted: (offerIds: string[]) => void;
};
