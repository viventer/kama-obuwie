import {
  getReturnTab,
  getTabStatuses,
  type ReturnTab,
} from "@/modules/returns/return-tabs";
import type { ReturnRow } from "@/modules/returns/schemas";
import type { StoreReturnStatus } from "@/modules/returns/status";
import { StoreReturnStatusSchema } from "@/modules/returns/status";

/** "Wszystkie" is every tab at once. */
export type TabFilter = ReturnTab | "ALL";
export type SourceFilter = "ALL" | ReturnRow["source"];
export type StatusFilter = "ALL" | StoreReturnStatus;

/** The filters of the table. They work together: a row has to pass all of them. */
export type Filters = {
  tab: TabFilter;
  source: SourceFilter;
  status: StatusFilter;
  query: string;
};

export const NO_FILTERS: Filters = {
  tab: "TODO",
  source: "ALL",
  status: "ALL",
  query: "",
};

export const PAGE_SIZE = 30;

export const hasQuery = ({ query }: Pick<Filters, "query">) =>
  query.trim() !== "";

/** The tab that is shown: a phrase searches every tab, so "Wszystkie" is active. */
export const getActiveTab = (filters: Filters): TabFilter =>
  hasQuery(filters) ? "ALL" : filters.tab;

/** Source, status or a phrase: what "Wyczyść filtry" clears. The tab stays. */
export const hasNarrowing = ({ source, status, query }: Filters) =>
  source !== "ALL" || status !== "ALL" || query.trim() !== "";

const matchesTab = (row: ReturnRow, tab: TabFilter) =>
  tab === "ALL" || getReturnTab(row) === tab;

const squash = (text: string) => text.toLowerCase().replace(/[#\s]/g, "");

/** Order or return number, a code from the label (also an older one), the customer and the products. */
function matchesQuery(row: ReturnRow, query: string): boolean {
  const { customer } = row;
  return squash(
    [
      row.number,
      ...row.codes,
      customer.name,
      customer.email,
      customer.login,
      customer.phoneNumber,
      ...row.items.map(({ name }) => name),
    ]
      .filter(Boolean)
      .join(" "),
  ).includes(squash(query));
}

/** How many rows each tab holds. The source, the status and the phrase do not change it. */
export function countByTab(rows: ReturnRow[]): Record<TabFilter, number> {
  const counts: Record<TabFilter, number> = {
    ALL: rows.length,
    TODO: 0,
    IN_PROGRESS: 0,
    CLOSED: 0,
  };
  for (const row of rows) counts[getReturnTab(row)] += 1;
  return counts;
}

/**
 * The statuses of the status filter for a tab. A finished return with a missing step is in "Do zrobienia" with its own
 * status, so a status of the rows that are really there is listed too.
 */
export function getStatusOptions(
  tab: TabFilter,
  rows: ReturnRow[],
): StoreReturnStatus[] {
  const listed = new Set(
    tab === "ALL" ? StoreReturnStatusSchema.options : getTabStatuses(tab),
  );
  for (const row of rows) if (matchesTab(row, tab)) listed.add(row.status);
  return StoreReturnStatusSchema.options.filter((status) => listed.has(status));
}

/** The rows of the table. "Do zrobienia" has the longest waiting first, every other list the newest. */
export function filterRows(rows: ReturnRow[], filters: Filters): ReturnRow[] {
  const tab = getActiveTab(filters);
  const oldestFirst = tab === "TODO";
  return rows
    .filter(
      (row) =>
        matchesTab(row, tab) &&
        (filters.status === "ALL" || row.status === filters.status) &&
        (filters.source === "ALL" || row.source === filters.source) &&
        (!hasQuery(filters) || matchesQuery(row, filters.query)),
    )
    .sort(
      (a, b) =>
        (oldestFirst ? 1 : -1) *
        (Date.parse(a.statusChangedAt) - Date.parse(b.statusChangedAt)),
    );
}

export const getPageCount = (total: number) =>
  Math.max(1, Math.ceil(total / PAGE_SIZE));
