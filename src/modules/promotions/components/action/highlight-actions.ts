import { HIGHLIGHT_OPERATION_TYPE } from "@/modules/promotions/schemas";
import type { ActionSummary } from "@/server/background-actions/types";

/** The element above the list, where the focus goes when the confirmation closes after the start of an action. */
export const STATUS_ID = "highlight-status";

/** Blocks above the list at once. The rest is one link away, so old failures never push the list off the screen. */
export const MAX_SHOWN = 3;

export const isHighlightAction = (action: ActionSummary): boolean =>
  action.type === HIGHLIGHT_OPERATION_TYPE;

const RESULT_MS = 24 * 60 * 60_000;

/** The action that ended last, if that was in the last day. */
export const lastResult = (
  actions: ActionSummary[],
): ActionSummary | undefined =>
  actions
    .filter(({ finishedAt }) => Date.now() - (finishedAt ?? 0) < RESULT_MS)
    .sort((a, b) => (b.finishedAt ?? 0) - (a.finishedAt ?? 0))[0];

/**
 * Which actions of highlights stand above the list. Always the running ones and the ones that need a person
 * ("Nieudana" and "Wymaga uwagi"), newest first and at most `MAX_SHOWN`; when there are more, running ones come first,
 * then those that need a person.
 * Finished actions stay while the page is open (`openedHere`), the newest one for a day (`lastResult`); the tab keeps
 * them for 7 days.
 */
export function chooseShown(
  actions: ActionSummary[],
  openedHere: ReadonlySet<string>,
): { shown: ActionSummary[]; hidden: number } {
  const newestFirst = (a: ActionSummary, b: ActionSummary) =>
    b.startedAt - a.startedAt || a.id.localeCompare(b.id);
  const worth = actions
    .filter(
      (action) =>
        action.state === "running" ||
        action.state === "failed" ||
        openedHere.has(action.id),
    )
    .sort(newestFirst);
  const running = worth.filter((action) => action.state === "running");
  // What needs a person goes before what only finished.
  const others = worth
    .filter((action) => action.state !== "running")
    .sort(
      (a, b) =>
        Number(b.state === "failed") - Number(a.state === "failed") ||
        newestFirst(a, b),
    );
  const room = Math.max(0, MAX_SHOWN - running.length);
  const shown = [...running, ...others.slice(0, room)].sort(newestFirst);
  // Only what needs a person is counted as hidden: a finished action that is not in `openedHere` was not on the list.
  const hidden = others
    .slice(room)
    .filter((action) => action.state === "failed").length;
  return { shown, hidden };
}
