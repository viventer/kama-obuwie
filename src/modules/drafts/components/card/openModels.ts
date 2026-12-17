import { useSyncExternalStore } from "react";
import { publicationState } from "@/modules/drafts/publicationState";
import type { DraftListItem } from "@/modules/drafts/types";

/**
 * The models open in the column next to the card (spec §2, step 4), in the order they were opened. Kept in the browser:
 * a broken value, a full storage or a model that is gone only costs the column its memory.
 */
const KEY = "kama-obuwie:drafts:open";
const NONE: string[] = [];

const listeners = new Set<() => void>();
let cache: { raw: string | null; ids: string[] } = { raw: null, ids: NONE };

function readRaw(): string | null {
  try {
    return window.localStorage.getItem(KEY);
  } catch {
    return null;
  }
}

function parse(raw: string | null): string[] {
  try {
    const value: unknown = JSON.parse(raw ?? "[]");
    if (!Array.isArray(value)) return NONE;
    return [
      ...new Set(
        value.filter((id): id is string => typeof id === "string" && id !== ""),
      ),
    ];
  } catch {
    return NONE;
  }
}

/** The same array until the storage changes, as `useSyncExternalStore` needs. */
function snapshot(): string[] {
  const raw = readRaw();
  if (raw !== cache.raw) cache = { raw, ids: parse(raw) };
  return cache.ids;
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  // Another tab of the panel.
  window.addEventListener("storage", listener);
  return () => {
    listeners.delete(listener);
    window.removeEventListener("storage", listener);
  };
}

export const useOpenModels = (): string[] =>
  useSyncExternalStore(subscribe, snapshot, () => NONE);

/** Reads the newest list before the change, so another screen or tab is not overwritten. */
export function updateOpenModels(change: (ids: string[]) => string[]): void {
  try {
    window.localStorage.setItem(KEY, JSON.stringify(change(snapshot())));
  } catch {
    return;
  }
  for (const listener of listeners) listener();
}

export const openModel = (id: string) =>
  updateOpenModels((ids) => (ids.includes(id) ? ids : [...ids, id]));

export const closeModels = (...closed: string[]) =>
  updateOpenModels((ids) => ids.filter((id) => !closed.includes(id)));

/**
 * The first open model after `currentId` that somebody can work on: not locked by another person, not waiting for
 * another draft, without a publication. "Następny" and the card after "Wystaw" go there.
 */
export function nextOpenModel(
  openIds: string[],
  models: DraftListItem[] | undefined,
  currentId: string,
): DraftListItem | null {
  return (
    openIds
      .filter((id) => id !== currentId)
      .flatMap((id) => models?.find(({ draft }) => draft.id === id) ?? [])
      .find(
        ({ draft, lock, publication }) =>
          lock?.kind !== "other" &&
          !draft.waitsForDraft &&
          publicationState(publication) === null,
      ) ?? null
  );
}
