import type {
  ActionItem,
  ActionSummary,
} from "@/server/background-actions/types";

export type StateFilter = "all" | "failed" | "running" | "succeeded";

/** The filters of the tab. They work together: an action has to pass all of them. */
export type Filters = {
  state: StateFilter;
  mine: boolean;
  /** An operation type, or empty for all kinds. */
  kind: string;
  query: string;
};

export const NO_FILTERS: Filters = {
  state: "all",
  mine: false,
  kind: "",
  query: "",
};

export const STATE_FILTERS: Array<{
  id: StateFilter;
  label: string;
  test: (action: ActionSummary) => boolean;
}> = [
  { id: "all", label: "Wszystkie", test: () => true },
  { id: "failed", label: "Nieudane", test: ({ state }) => state === "failed" },
  {
    id: "running",
    label: "Trwające",
    test: ({ state }) => state === "running",
  },
  // Only actions that fully succeeded: a stopped or settled one is not "Udane".
  {
    id: "succeeded",
    label: "Udane",
    test: ({ state }) => state === "succeeded",
  },
];

/** Searching starts from two characters: the server refuses shorter phrases. */
export const MIN_SEARCH = 2;

export const hasFilters = ({ state, mine, kind, query }: Filters) =>
  state !== "all" || mine || kind !== "" || query.trim() !== "";

const term = (query: string) => query.trim().toLowerCase();

/** The title or the name of the kind contains the phrase: then the whole action is shown, not only its items. */
export const titleMatches = (
  { title }: ActionSummary,
  kindLabel: string,
  query: string,
) => `${title} ${kindLabel}`.toLowerCase().includes(term(query));

/** Everything except the state: used by the counters of the state filters. */
export function passesOthers(
  action: ActionSummary,
  filters: Filters,
  viewerId: string,
  kindLabel: string,
  matched: ActionItem[] | undefined,
): boolean {
  if (filters.mine && action.author.id !== viewerId) return false;
  if (filters.kind && action.type !== filters.kind) return false;
  if (!term(filters.query)) return true;
  return (
    titleMatches(action, kindLabel, filters.query) || (matched?.length ?? 0) > 0
  );
}
