import "server-only";

import { type Actor, authorize } from "@/server/auth/permissions";
import { ensureWatchdogs } from "@/server/background-actions/service";
import {
  RETENTION_MS,
  readItems,
  readSummaries,
  SYSTEM_TYPE,
} from "@/server/background-actions/store";
import type {
  ActionItem,
  ActionSummary,
  BackgroundActionsResponse,
  ItemSearchResult,
} from "@/server/background-actions/types";
import type { ActionsQuery } from "../schemas";
import { operationLabels, operationNouns } from "./operations";

/**
 * The body of `GET /api/background-actions`. The summaries are one Redis command; items only when asked for. Old
 * finished actions are hidden here and removed by the watchdog.
 */
export async function getBackgroundActions(
  actor: Actor,
  query: ActionsQuery,
): Promise<BackgroundActionsResponse> {
  authorize(actor, "panel.access");
  const now = Date.now();
  const actions = (await readSummaries()).filter((s) => isListed(s, now));
  await ensureWatchdogs(actions, now);

  const ids = new Set<string>();
  if (query.items)
    for (const action of actions)
      if (action.state === "failed" || action.state === "running")
        ids.add(action.id);
  if (query.id) ids.add(query.id);
  const items =
    ids.size > 0
      ? Object.fromEntries(
          await Promise.all(
            [...ids].map(async (id) => [id, await readItems(id)] as const),
          ),
        )
      : undefined;

  return {
    viewerId: actor.kind === "user" ? actor.userId : "system",
    actions,
    ...(items ? { items } : {}),
    labels: { ...operationLabels(), [SYSTEM_TYPE]: "Zadania automatyczne" },
    nouns: {
      ...operationNouns(),
      [SYSTEM_TYPE]: ["zadanie", "zadania", "zadań"],
    },
  };
}

/** Items of every action whose name, description, group or key contain the phrase. */
export async function searchActionItems(
  actor: Actor,
  query: string,
): Promise<ItemSearchResult[]> {
  authorize(actor, "panel.access");
  const now = Date.now();
  const phrase = query.trim().toLocaleLowerCase("pl");
  const actions = (await readSummaries()).filter((s) => isListed(s, now));
  const results = await Promise.all(
    actions.map(async (action) => ({
      actionId: action.id,
      items: (await readItems(action.id)).filter((item) =>
        matches(item, phrase),
      ),
    })),
  );
  return results.filter((result) => result.items.length > 0);
}

/** Succeeded, stopped and resolved actions leave the list 7 days after their end (K10). */
function isListed(summary: ActionSummary, now: number): boolean {
  if (summary.state === "running" || summary.state === "failed") return true;
  return (summary.finishedAt ?? summary.startedAt) > now - RETENTION_MS;
}

function matches(item: ActionItem, phrase: string): boolean {
  return [item.key, item.name, item.description, item.group].some((field) =>
    field?.toLocaleLowerCase("pl").includes(phrase),
  );
}
