"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { PromotionColour, PromotionView } from "../schemas";
import type { OfferStates, SelectedOffer } from "./contract";
import {
  afterRead,
  type Choices,
  multipleSet,
  selectedOffers,
  sizeClicked,
  toggled,
  without,
  withProposals,
} from "./selection";

export type Selection = {
  /** In the order of the list, without busy and highlighted offers. */
  selected: SelectedOffer[];
  /** What the person did with each colour, for the rows. The rows show `selected` and nothing else as chosen. */
  choices: Choices;
  remove(offerIds: string[]): void;
  /** The checkbox, the photo and the name. `fallbackSize`: the size to choose when none is remembered. */
  toggleColour(colour: PromotionColour, fallbackSize: string | undefined): void;
  clickSize(colour: PromotionColour, size: string): void;
  /** `rank`: when switched off, the size with the highest rank stays. */
  setMultiple(
    colour: PromotionColour,
    multiple: boolean,
    rank: (size: string) => number,
  ): void;
};

/** Where an offer sits: which colour and which size. */
function offerIndex(
  colours: readonly PromotionColour[],
): ReadonlyMap<string, { colourId: string; size: string }> {
  const index = new Map<string, { colourId: string; size: string }>();
  for (const colour of colours) {
    for (const { offerId, size } of colour.sizes) {
      if (offerId !== null) index.set(offerId, { colourId: colour.id, size });
    }
  }
  return index;
}

const proposedOffers = (
  view: PromotionView,
  index: ReturnType<typeof offerIndex>,
) =>
  [...view.proposals.fresh, ...view.proposals.proven].flatMap(
    (offerId) => index.get(offerId) ?? [],
  );

/**
 * Chosen offers, at first the proposals. Lives only in the state of the page. Reading the data again keeps the choice:
 * the page is also read after an action ends, and choosing the proposals again would undo "the choice is empty after
 * sending". Only NEW data from Allegro (another `fetchedAt`) replaces the proposals the person never touched with the
 * new ones; what the person touched stays.
 */
export function useSelection(
  view: PromotionView,
  offerStates: OfferStates,
): Selection {
  const index = useMemo(() => offerIndex(view.colours), [view.colours]);
  const [choices, setChoices] = useState<Choices>(() =>
    withProposals(new Map(), proposedOffers(view, index)),
  );

  // Adjusting state while rendering, so the new proposals are chosen in the same pass and nothing flashes.
  const fetchedAt = view.data?.fetchedAt;
  const [seen, setSeen] = useState(fetchedAt);
  if (seen !== fetchedAt) {
    setSeen(fetchedAt);
    setChoices((current) =>
      afterRead(current, seen, fetchedAt, proposedOffers(view, index)),
    );
  }

  // The order of the list: proposals, then the rest as the data gives it.
  const ordered = useMemo(() => {
    const byId = new Map(view.colours.map((colour) => [colour.id, colour]));
    const first = proposedOffers(view, index).flatMap(({ colourId }) => {
      const colour = byId.get(colourId);
      return colour ? [colour] : [];
    });
    return [...new Set([...first, ...view.colours])];
  }, [view, index]);

  const selected = useMemo(
    () => selectedOffers(ordered, choices, offerStates),
    [ordered, choices, offerStates],
  );

  // Handlers must read the newest states without changing identity, or every row would render again.
  const latest = useRef({ offerStates, index });
  useEffect(() => {
    latest.current = { offerStates, index };
  });

  const remove = useCallback((offerIds: string[]) => {
    const { index: current } = latest.current;
    const removed = offerIds.flatMap((id) => current.get(id) ?? []);
    setChoices((choices) => without(choices, removed));
  }, []);
  const toggleColour = useCallback(
    (colour: PromotionColour, fallbackSize: string | undefined) =>
      setChoices((choices) =>
        toggled(choices, colour, latest.current.offerStates, fallbackSize),
      ),
    [],
  );
  const clickSize = useCallback(
    (colour: PromotionColour, size: string) =>
      setChoices((choices) =>
        sizeClicked(choices, colour, size, latest.current.offerStates),
      ),
    [],
  );
  const setMultiple = useCallback(
    (
      colour: PromotionColour,
      multiple: boolean,
      rank: (size: string) => number,
    ) =>
      setChoices((choices) =>
        multipleSet(
          choices,
          colour,
          multiple,
          latest.current.offerStates,
          rank,
        ),
      ),
    [],
  );

  return { selected, choices, remove, toggleColour, clickSize, setMultiple };
}
