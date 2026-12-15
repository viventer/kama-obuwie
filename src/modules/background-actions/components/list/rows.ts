import {
  groupSharedReasons,
  type SharedReasonGroup,
} from "@/modules/background-actions/group-reasons";
import type { ActionItem } from "@/server/background-actions/types";
import { CASES, isCase } from "./status";

/**
 * The rows of an action block: the cases (failed items and those that retry), in a fixed order. The order is made when
 * the list is laid out (K18) and only extended after that: an item that gets fixed stays in its place and shows the
 * result, one that starts to fail is added at the end.
 */
export type RowLayout = { keys: string[]; groups: SharedReasonGroup[] };

export type Row =
  | { kind: "item"; item: ActionItem }
  | { kind: "shared"; group: SharedReasonGroup; items: ActionItem[] };

export const EMPTY_LAYOUT: RowLayout = { keys: [], groups: [] };

/** Cases by the order of the groups (colours), then by kind, then by position in the action. */
export function layoutRows(
  items: ActionItem[],
  groupOrder: string[] = [],
): RowLayout {
  const groupRank = ({ group }: ActionItem) => {
    const rank = group ? groupOrder.indexOf(group) : -1;
    return rank === -1 ? groupOrder.length : rank;
  };
  const cases = items
    .filter(isCase)
    .sort(
      (a, b) =>
        groupRank(a) * 10 +
          CASES[a.state].order -
          (groupRank(b) * 10 + CASES[b.state].order) || a.index - b.index,
    );
  return {
    keys: cases.map((item) => item.key),
    groups: groupSharedReasons(cases),
  };
}

/** Adds the cases that appeared since the layout was made. */
export function extendLayout(
  layout: RowLayout,
  items: ActionItem[],
): RowLayout {
  const known = new Set(layout.keys);
  const added = items
    .filter((item) => isCase(item) && !known.has(item.key))
    .map((item) => item.key);
  return added.length
    ? { ...layout, keys: [...layout.keys, ...added] }
    : layout;
}

/** Without grouping, in a search: the matching items are shown one by one so the one searched for is visible. */
export function buildRows(
  layout: RowLayout,
  items: ActionItem[],
  grouped: boolean,
): Row[] {
  const byKey = new Map(items.map((item) => [item.key, item]));
  const groupOf = new Map<string, SharedReasonGroup>();
  if (grouped)
    for (const group of layout.groups)
      for (const key of group.keys) groupOf.set(key, group);
  const rows: Row[] = [];
  const shown = new Set<SharedReasonGroup>();
  for (const key of layout.keys) {
    const item = byKey.get(key);
    if (!item) continue;
    const group = groupOf.get(key);
    if (!group) rows.push({ kind: "item", item });
    else if (!shown.has(group)) {
      shown.add(group);
      rows.push({
        kind: "shared",
        group,
        items: group.keys.flatMap((k) => byKey.get(k) ?? []),
      });
    }
  }
  return rows;
}

export const rowItems = (row: Row): ActionItem[] =>
  row.kind === "item" ? [row.item] : row.items;
export const rowId = (row: Row): string =>
  row.kind === "item" ? row.item.key : `shared:${row.group.fixKey}`;
