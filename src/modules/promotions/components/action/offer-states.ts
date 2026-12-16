import type {
  ActionItem,
  ActionSummary,
  ItemState,
} from "@/server/background-actions/types";
import { isBusy, type OfferStates } from "../contract";

/** The items of one action of highlights, as F9 gave them. */
export type ActionItems = { action: ActionSummary; items: ActionItem[] };

/** Offer id → ids of the actions whose item for that offer is old news: see `staleItems`. */
export type StaleItems = ReadonlyMap<string, ReadonlySet<string>>;

/**
 * The state of every offer as the actions say it, the newest action last so it wins. What the actions do not mention
 * stays as it was: a read of F9 that comes without an offer (it has not seen the action yet, or the read failed) never
 * frees it. `stale` items are skipped.
 */
export function applyActionItems(
  current: OfferStates,
  sources: ActionItems[],
  stale: StaleItems,
): OfferStates {
  const next = new Map(current);
  const oldestFirst = [...sources].sort(
    (a, b) => a.action.startedAt - b.action.startedAt,
  );
  for (const { action, items } of oldestFirst) {
    for (const item of items) {
      if (stale.get(item.key)?.has(action.id)) continue;
      next.set(item.key, item.state);
    }
  }
  const same =
    next.size === current.size &&
    [...next].every(([key, state]) => current.get(key) === state);
  return same ? current : next;
}

/** Offers sent a moment ago: busy, whatever F9 has said about them so far. */
export function markWaiting(
  current: OfferStates,
  offerIds: string[],
): OfferStates {
  const next = new Map(current);
  for (const id of offerIds) next.set(id, "waiting" satisfies ItemState);
  return next;
}

/**
 * Items of earlier actions that are not busy and were in the last read when these offers were sent. They are old news
 * (a failed item of an earlier attempt): the action started now has not reached F9's read yet, and such an item must
 * not free the offer again.
 */
export function staleItems(
  offerIds: string[],
  sources: ActionItems[],
): StaleItems {
  const sent = new Set(offerIds);
  const stale = new Map<string, Set<string>>();
  for (const { action, items } of sources) {
    for (const item of items) {
      if (!sent.has(item.key) || isBusy(item.state)) continue;
      const ids = stale.get(item.key) ?? new Set<string>();
      ids.add(action.id);
      stale.set(item.key, ids);
    }
  }
  return stale;
}

/** Offers that are busy here while no item of the given actions speaks about them: F9 has not told yet. */
export function unreportedBusy(
  current: OfferStates,
  sources: ActionItems[],
): string[] {
  const known = new Set(
    sources.flatMap(({ items }) => items.map((item) => item.key)),
  );
  return [...current]
    .filter(([id, state]) => isBusy(state) && !known.has(id))
    .map(([id]) => id);
}

/** Some offer was busy and is not any more: an action has ended for it. */
export function anyFreed(before: OfferStates, after: OfferStates): boolean {
  return [...before].some(
    ([id, state]) => isBusy(state) && !isBusy(after.get(id)),
  );
}
