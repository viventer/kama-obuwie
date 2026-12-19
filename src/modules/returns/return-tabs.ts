import type { ReturnRow } from "./schemas";
import { type StoreReturnStatus, StoreReturnStatusSchema } from "./status";

export type ReturnTab = "TODO" | "IN_PROGRESS" | "CLOSED";

const TABS: Record<StoreReturnStatus, ReturnTab> = {
  DELIVERED: "TODO",
  HELD: "TODO",
  NEEDS_CHECK: "TODO",
  CREATED: "IN_PROGRESS",
  SENT: "IN_PROGRESS",
  REFUND_PENDING: "IN_PROGRESS",
  DONE: "CLOSED",
  REJECTED: "CLOSED",
  EXPIRED: "CLOSED",
};

/** The tabs of the table in the order of the screen. "Wszystkie" is no tab of a row, see `components/panel/list/filters.ts`. */
export const RETURN_TABS: { tab: ReturnTab; label: string }[] = [
  { tab: "TODO", label: "Do zrobienia" },
  { tab: "IN_PROGRESS", label: "W toku" },
  { tab: "CLOSED", label: "Zakończone" },
];

/** The statuses of a tab, in the order of the status list. "Do zrobienia" also holds finished returns with a missing step. */
export const getTabStatuses = (tab: ReturnTab): StoreReturnStatus[] =>
  StoreReturnStatusSchema.options.filter((status) => TABS[status] === tab);

/** The tab of a row. A finished return with a missing step is still to do. */
export const getReturnTab = (
  row: Pick<ReturnRow, "status" | "problem">,
): ReturnTab => (row.problem ? "TODO" : TABS[row.status]);

/** The store return that has waited the longest in "Do zrobienia", apart from the open one. */
export function getNextToDo(rows: ReturnRow[], openId: string): string | null {
  const next = rows
    .filter(
      (row) =>
        row.source === "SHOP" &&
        row.id !== openId &&
        getReturnTab(row) === "TODO",
    )
    .sort(
      (a, b) => Date.parse(a.statusChangedAt) - Date.parse(b.statusChangedAt),
    )[0];
  return next?.id ?? null;
}
