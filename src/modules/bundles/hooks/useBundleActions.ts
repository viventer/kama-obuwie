"use client";

import { useRouter } from "next/navigation";
import { useEffect, useRef } from "react";
import {
  useActionsPageOpen,
  useBackgroundActions,
} from "@/modules/background-actions/hooks/useBackgroundActions";
import type {
  ActionSummary,
  BackgroundActionsResponse,
} from "@/server/background-actions/types";
import {
  CHECK_OPERATION_TYPE,
  isAutomationAction,
  PUBLISH_OPERATION_TYPE,
} from "../schemas";

export const isPublishAction = (action: ActionSummary): boolean =>
  action.type === PUBLISH_OPERATION_TYPE;

/** A publishing started in the panel. The automation shows its own progress and failures itself. */
export const isManualPublishAction = (action: ActionSummary): boolean =>
  isPublishAction(action) && !isAutomationAction(action.id);

const isBundleAction = (action: ActionSummary): boolean =>
  action.type === CHECK_OPERATION_TYPE || isPublishAction(action);

/** The item of the newest failed check started after `since`, with its reason. A check settled by hand is not one. */
export function failedCheckItem(
  data: BackgroundActionsResponse | undefined,
  since: number,
) {
  const [last] = (data?.actions ?? [])
    .filter(
      (action) =>
        action.type === CHECK_OPERATION_TYPE &&
        action.state === "failed" &&
        action.startedAt > since,
    )
    .sort((a, b) => b.startedAt - a.startedAt);
  return last && data?.items?.[last.id]?.[0];
}

const stampOf = ({ state, progressAt, counts }: ActionSummary) =>
  `${state}:${progressAt}:${Object.values(counts).join(",")}`;

const changedAt = ({ startedAt, progressAt, finishedAt = 0 }: ActionSummary) =>
  Math.max(startedAt, progressAt, finishedAt);

/**
 * The actions of bundles, from the one poll of the panel. The page shows both kinds itself, so they give no message when
 * they end. Whenever one of them changes, the data of the page is read again: it has no polling of its own.
 * `readAt` is when the server read that data.
 */
export function useBundleActions(readAt: number) {
  const source = useBackgroundActions();
  useActionsPageOpen({ shows: isBundleAction });
  const router = useRouter();
  const seen = useRef(new Map<string, string>());
  const readAtRef = useRef(readAt);
  readAtRef.current = readAt;

  useEffect(() => {
    if (!source.data) return;
    let stale = false;
    for (const action of source.data.actions.filter(isBundleAction)) {
      const stamp = stampOf(action);
      const before = seen.current.get(action.id);
      seen.current.set(action.id, stamp);
      // One seen for the first time counts only when it changed after the server read the page.
      if (
        before === undefined
          ? changedAt(action) > readAtRef.current
          : before !== stamp
      )
        stale = true;
    }
    if (stale) router.refresh();
  }, [source.data, router]);

  return source;
}
