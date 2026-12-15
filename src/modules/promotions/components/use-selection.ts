"use client";

import type { PromotionView } from "../schemas";
import type { OfferStates, SelectedOffer } from "./contract";

export type Selection = {
  /** In the order of the list, without busy and highlighted offers. */
  selected: SelectedOffer[];
  remove(offerIds: string[]): void;
};

/** Chosen offers, at first the proposals. Lives only in the state of the page. */
export function useSelection(
  _view: PromotionView,
  _offerStates: OfferStates,
): Selection {
  return { selected: [], remove: () => {} };
}
