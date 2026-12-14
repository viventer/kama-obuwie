import type { ActionItem, ItemFix } from "@/server/background-actions/types";

/** Items that failed with the same reason and are fixed in the same place: one row, one fix, one retry. */
export type SharedReasonGroup = {
  fixKey: string;
  reason: string;
  fix: ItemFix;
  /** Item keys in the order of the given items. */
  keys: string[];
};

/** A group needs at least this many items. One item with a reason stays a normal row. */
const MIN_GROUP_SIZE = 2;

/**
 * Spec §3.3, "Wspólny powód": data errors with the same `fix.key` and the same reason text. The same reason in
 * different places (two orders with a bad phone number) has different keys, so it stays in separate rows: one fix would
 * not settle them. Groups come in the order of their first item.
 */
export function groupSharedReasons(items: ActionItem[]): SharedReasonGroup[] {
  const groups = new Map<string, SharedReasonGroup>();
  for (const { key, state, reason, fix } of items) {
    if (state !== "data_error" || !fix || !reason) continue;
    const id = JSON.stringify([fix.key, reason]);
    const group = groups.get(id);
    if (group) group.keys.push(key);
    else groups.set(id, { fixKey: fix.key, reason, fix, keys: [key] });
  }
  return [...groups.values()].filter(
    ({ keys }) => keys.length >= MIN_GROUP_SIZE,
  );
}
