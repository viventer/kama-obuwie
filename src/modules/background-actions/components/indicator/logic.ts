/**
 * Pure rules of the indicator, its preview and the end-of-action messages (spec §3.1, §3.2, §5.4). No React, so the
 * rules are tested without a browser.
 */
import type {
  ActionSummary,
  ResultButton,
} from "@/server/background-actions/types";

export const PREVIEW_LIMIT = 6;

/** The page of the tab. `?action=<id>` is the action to show first. */
export const ACTIONS_PAGE = "/admin-panel/background-actions";
export const actionHref = (actionId: string) =>
  `${ACTIONS_PAGE}?action=${encodeURIComponent(actionId)}`;

// ---------- Counts ----------

/** Items that ended with something to do: errors, "needs check" and the warning of a success. */
export const failedItems = (a: ActionSummary) =>
  a.counts.data_error +
  a.counts.transient_error +
  a.counts.needs_check +
  a.counts.warning;

export const succeededItems = (a: ActionSummary) =>
  a.counts.succeeded + a.counts.warning;

/** Items that have a result: everything except the ones that wait, run or retry. */
export const doneItems = (a: ActionSummary) =>
  a.total - a.counts.waiting - a.counts.running - a.counts.retrying;

/** Everything ran, but something is left to do: not "Nieudana", the action "Wymaga uwagi". */
export const onlyWarnings = (a: ActionSummary) =>
  a.state === "failed" &&
  a.counts.data_error + a.counts.transient_error + a.counts.needs_check === 0 &&
  a.counts.warning > 0;

/** The numbers of the indicator and of the link in the menu: failed and running actions. */
export function countActions(actions: ActionSummary[]) {
  return {
    failed: actions.filter((a) => a.state === "failed").length,
    running: actions.filter((a) => a.state === "running").length,
  };
}

// ---------- Preview ----------

/**
 * Up to 6 entries: failed and running ones of everybody, then my recently succeeded ones, each group newest first.
 * The preview keeps these ids while it is open, so an entry does not move from under the cursor.
 */
export function pickPreview(
  actions: ActionSummary[],
  viewerId: string,
  limit = PREVIEW_LIMIT,
): string[] {
  const newest = [...actions].sort((a, b) => b.startedAt - a.startedAt);
  const of = (state: ActionSummary["state"], mine = false) =>
    newest.filter(
      (a) => a.state === state && (!mine || a.author.id === viewerId),
    );
  return [...of("failed"), ...of("running"), ...of("succeeded", true)]
    .slice(0, limit)
    .map((a) => a.id);
}

/** The first line of an entry: what happened, as in the list. */
export function stateLabel(a: ActionSummary): string {
  if (onlyWarnings(a)) return "Wymaga uwagi";
  switch (a.state) {
    case "failed":
      return a.repeats ? "Nieudane" : `Nieudane: ${failedItems(a)}`;
    case "running":
      return `${a.stopped ? "Zatrzymywanie" : "Trwa"}, ${doneItems(a)} z ${a.total}`;
    case "stopped":
      return "Zatrzymana";
    case "resolved":
      return "Załatwiona ręcznie";
    case "succeeded":
      return "Udana";
  }
}

/** The second line of an entry. */
export function progressLabel(a: ActionSummary): string {
  if (a.state === "running") {
    const failed = failedItems(a);
    return `${doneItems(a) - a.counts.skipped} z ${a.total}${failed ? `, nieudane: ${failed}` : ""}`;
  }
  const failed = failedItems(a);
  if (a.state === "failed") {
    return a.repeats
      ? `${a.repeats}. raz z rzędu`
      : `do załatwienia: ${failed} z ${a.total}`;
  }
  return `udane: ${succeededItems(a)} z ${a.total}`;
}

/** Share of finished items, skipped ones not counted. */
export const progressPercent = (a: ActionSummary) =>
  a.total === 0 ? 0 : (100 * (doneItems(a) - a.counts.skipped)) / a.total;

// ---------- End-of-action messages ----------

/**
 * My actions that were running in the previous read and are not now. A message for an action finished earlier is never
 * made: without a previous read, or for an action the previous read did not know, there is nothing to compare. A stopped
 * action is the decision of the person, so it gets no message.
 */
export function finishedMine(
  previous: ActionSummary[] | undefined,
  next: ActionSummary[],
  viewerId: string,
): ActionSummary[] {
  if (!previous) return [];
  const before = new Map(previous.map((a) => [a.id, a]));
  return next.filter(
    (a) =>
      a.author.id === viewerId &&
      before.get(a.id)?.state === "running" &&
      (a.state === "succeeded" || a.state === "failed"),
  );
}

// ---------- Texts ----------

/** Polish plural: 1 → one, 2–4 (not 12–14) → few, the rest → many. */
export function pluralForm(
  n: number,
  [one, few, many]: [string, string, string],
): string {
  const lastTwo = n % 100;
  const last = n % 10;
  if (n === 1) return one;
  return last >= 2 && last <= 4 && !(lastTwo >= 12 && lastTwo <= 14)
    ? few
    : many;
}

/** "Pobierz 10 etykiet": the verb, the number of succeeded items and the noun in the form for that number. */
export const resultLabel = (result: ResultButton, count: number) =>
  `${result.verb} ${count} ${pluralForm(count, result.noun)}`;

export const ITEMS: [string, string, string] = [
  "element",
  "elementy",
  "elementów",
];

const WARSAW = "Europe/Warsaw";
const dayOf = (ms: number) =>
  new Intl.DateTimeFormat("sv-SE", { timeZone: WARSAW }).format(ms);

/** "dziś, 10:12", "wczoraj, 14:30", "9.12, 11:20" in the time of the shop. */
export function formatWhen(ms: number, now: number): string {
  const time = new Intl.DateTimeFormat("pl-PL", {
    timeZone: WARSAW,
    hour: "numeric",
    minute: "2-digit",
  }).format(ms);
  const day = dayOf(ms);
  if (day === dayOf(now)) return `dziś, ${time}`;
  if (day === dayOf(now - 24 * 60 * 60 * 1000)) return `wczoraj, ${time}`;
  const date = new Intl.DateTimeFormat("pl-PL", {
    timeZone: WARSAW,
    day: "numeric",
    month: "numeric",
  }).format(ms);
  return `${date}, ${time}`;
}

// ---------- Polling (spec §5.4) ----------

export const POLL_FAST_MS = 5_000;
export const POLL_MEDIUM_MS = 15_000;
export const POLL_SLOW_MS = 60_000;
/** Fetches on an event (a started action, navigation, a visible tab) come at most this often. */
export const MIN_FETCH_GAP_MS = 15_000;
/** No movement for this long: no polling until the person moves again. */
export const IDLE_AFTER_MS = 10 * 60_000;

/** The pause until the next read. The tab or a page of an action is open and something runs: 5 s; my action runs: 15 s. */
export function pollInterval(state: {
  actionsPageOpen: boolean;
  anyRunning: boolean;
  mineRunning: boolean;
}): number {
  if (state.actionsPageOpen && state.anyRunning) return POLL_FAST_MS;
  if (state.mineRunning) return POLL_MEDIUM_MS;
  return POLL_SLOW_MS;
}
