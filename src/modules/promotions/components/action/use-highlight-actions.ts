"use client";

import { useState } from "react";
import type { HighlightActions } from "@/modules/promotions/components/contract";
import type { ItemState } from "@/server/background-actions/types";

/** The states of offers in background actions: first those known when the page was read, then from the poll of F9. */
export function useHighlightActions(
  activeOfferIds: string[],
): HighlightActions {
  const [offerStates, setOfferStates] = useState<
    ReadonlyMap<string, ItemState>
  >(() => new Map(activeOfferIds.map((id) => [id, "waiting"])));

  return {
    offerStates,
    markStarted: (offerIds) =>
      setOfferStates(
        (states) =>
          new Map([
            ...states,
            ...offerIds.map((id): [string, ItemState] => [id, "waiting"]),
          ]),
      ),
  };
}
