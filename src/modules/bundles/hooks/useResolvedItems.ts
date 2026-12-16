"use client";

import { useEffect, useRef, useState } from "react";
import type { BackgroundActionsState } from "@/modules/background-actions/hooks/useBackgroundActions";
import type {
  ActionItem,
  ActionSummary,
} from "@/server/background-actions/types";

/**
 * The items of the actions marked as settled by a person. The poll carries those of running and failed ones only, so
 * after a reload they are asked for.
 */
export function useResolvedItems(
  { data, loadAction }: BackgroundActionsState,
  actions: ActionSummary[],
): ActionItem[][] {
  const [loaded, setLoaded] = useState<Record<string, ActionItem[]>>({});
  const asked = useRef(new Set<string>());
  const resolved = actions.filter((action) => action.state === "resolved");

  // With the next read of the poll: that is also when a failed request is made again.
  useEffect(() => {
    for (const { id } of resolved) {
      if (asked.current.has(id)) continue;
      asked.current.add(id);
      loadAction(id)
        .then((items) => setLoaded((now) => ({ ...now, [id]: items })))
        .catch(() => asked.current.delete(id));
    }
  }, [data]);

  return resolved.map(({ id }) => loaded[id] ?? []);
}
