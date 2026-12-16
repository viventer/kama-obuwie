"use client";

import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { useBackgroundActions } from "@/modules/background-actions/hooks/useBackgroundActions";
import type {
  ActionItem,
  ActionSummary,
} from "@/server/background-actions/types";
import type { HighlightActions, OfferStates } from "../contract";
import { isHighlightAction } from "./highlight-actions";
import {
  type ActionItems,
  anyFreed,
  applyActionItems,
  markWaiting,
  type StaleItems,
  staleItems,
  unreportedBusy,
} from "./offer-states";

/** Finished actions are read one by one only to settle offers that are still busy here; never more than this many. */
const SETTLE_READS = 3;

const signatureOf = (action: ActionSummary) =>
  `${action.state}:${action.progressAt}:${Object.values(action.counts).join(",")}`;

/**
 * The states of offers in background actions: first those known when the page was read, then the poll of F9
 * (`useBackgroundActions`, one for the whole panel). An offer never goes back to free because a read did not mention it:
 * only an item of F9 changes its state. When an action ends while the page is open the page data is read again, once.
 */
export function useHighlightActions(
  activeOfferIds: string[],
): HighlightActions {
  const { data, refresh, loadAction } = useBackgroundActions();
  const router = useRouter();
  const [offerStates, setOfferStates] = useState<OfferStates>(
    () => new Map(activeOfferIds.map((id) => [id, "waiting"])),
  );

  // What the next read of F9 is compared with. Written only here, so it is always the state on the screen.
  const current = useRef(offerStates);
  const stale = useRef(new Map<string, Set<string>>() as StaleItems);
  const latest = useRef(data);
  const running = useRef(new Set<string>());
  // Actions whose end already made the page read its data again: once each, so nothing here can loop.
  const refreshed = useRef(new Set<string>());
  const settled = useRef(
    new Map<string, { signature: string; items: ActionItem[] }>(),
  );
  const reading = useRef(new Set<string>());
  latest.current = data;

  const commit = (next: OfferStates) => {
    if (next === current.current) return;
    current.current = next;
    setOfferStates(next);
  };

  /** The items of the highlight actions: the ones the poll carries, and the ones read here for an action that ended. */
  const sourcesOf = (polledOnly = false): ActionItems[] => {
    const actions = (latest.current?.actions ?? []).filter(isHighlightAction);
    return actions.flatMap((action) => {
      const items =
        latest.current?.items?.[action.id] ??
        (polledOnly ? undefined : settled.current.get(action.id)?.items);
      return items ? [{ action, items }] : [];
    });
  };

  // Runs when a read arrives and takes what it needs from the refs, so it is not a dependency of the effect.
  const reconcile = () => {
    const actions = (latest.current?.actions ?? []).filter(isHighlightAction);
    let ended = false;
    for (const action of actions) {
      if (action.state === "running") running.current.add(action.id);
      else if (running.current.delete(action.id)) {
        refreshed.current.add(action.id);
        ended = true;
      }
    }
    commit(applyActionItems(current.current, sourcesOf(), stale.current));

    // Busy offers that the poll does not carry: their action has ended (the poll carries only the items of running and
    // failed actions), or they were sent a moment ago and F9 has not shown the action yet. The final state of an ended
    // action has to be read.
    if (unreportedBusy(current.current, sourcesOf(true)).length === 0) {
      if (ended) router.refresh();
      return;
    }
    const candidates = actions
      .filter(
        (action) =>
          action.state !== "running" &&
          settled.current.get(action.id)?.signature !== signatureOf(action) &&
          !latest.current?.items?.[action.id],
      )
      .sort((a, b) => b.startedAt - a.startedAt)
      .slice(0, SETTLE_READS);
    for (const action of candidates) {
      if (reading.current.has(action.id)) continue;
      reading.current.add(action.id);
      const signature = signatureOf(action);
      loadAction(action.id)
        .then((items) => {
          settled.current.set(action.id, { signature, items });
          const before = current.current;
          commit(applyActionItems(before, sourcesOf(), stale.current));
          // The action ended while the page was open, though the poll never saw it run.
          if (
            anyFreed(before, current.current) &&
            !refreshed.current.has(action.id)
          ) {
            refreshed.current.add(action.id);
            router.refresh();
          }
        })
        .catch(() => undefined)
        .finally(() => reading.current.delete(action.id));
    }
    if (ended) router.refresh();
  };

  useEffect(() => {
    if (data) reconcile();
  }, [data]);

  return {
    offerStates,
    markStarted: (offerIds) => {
      stale.current = new Map([
        ...stale.current,
        ...staleItems(offerIds, sourcesOf()),
      ]);
      commit(markWaiting(current.current, offerIds));
      // At once, not after the 15 s gap: the person has just sent the offers and must see that something runs.
      refresh({ now: true });
    },
  };
}
