import "server-only";

import { getActionItems } from "@/server/background-actions/service";
import type { ActionItem, ItemState } from "@/server/background-actions/types";
import {
  type AutomationRun,
  automationActionId,
  type Proposal,
  parsePartItemKey,
} from "../schemas";
import { readRunBase, saveLastRun } from "./automation-store";
import { readBundles } from "./store";

type Outcome = Pick<ActionItem, "key" | "state" | "updatedAt">;

const WORKING: ItemState[] = ["waiting", "running", "retrying"];
/** `skipped`: a person stopped the action. */
const NOT_PUBLISHED: ItemState[] = ["data_error", "transient_error", "skipped"];

/**
 * The result of a run whose publishing has started. Counted from the beginning every time, never added to a saved
 * number: a message delivered twice and a later "Ponów" give the right one too. Without items the action was removed
 * long after its end, so only the snapshot tells what was published.
 */
export function countResult(
  base: AutomationRun,
  proposals: Proposal[],
  items: Outcome[],
): AutomationRun {
  const working = items.some(({ state }) => WORKING.includes(state));
  const unpublished =
    items.length > 0
      ? items
          .filter(({ state }) => NOT_PUBLISHED.includes(state))
          .map(({ key }) => parsePartItemKey(key).key)
      : proposals
          .filter(({ parts }) => parts.some((part) => !part.published))
          .map(({ key }) => key);
  const unpublishedModels = new Set(unpublished).size;
  return {
    ...base,
    finishedAt: working
      ? null
      : new Date(
          Math.max(
            Date.parse(base.startedAt),
            ...items.map(({ updatedAt }) => updatedAt),
          ),
        ).toISOString(),
    status: working ? "running" : unpublishedModels > 0 ? "partial" : "done",
    created: proposals
      .flatMap(({ parts }) => parts)
      .filter(({ published }) => published).length,
    removed: new Set(
      proposals
        .flatMap(({ automaticBundles }) => automaticBundles)
        .filter(({ deleted }) => deleted)
        .map(({ id }) => id),
    ).size,
    unpublishedModels,
  };
}

/** `ended`: the part that ends right now, before F9 saves it. Null: the data of the run have expired. */
export async function readRunResult(
  runId: string,
  ended?: Pick<Outcome, "key" | "state">,
): Promise<AutomationRun | null> {
  // The items first: a part saves what it did in the snapshot before F9 ends it.
  const items = await getActionItems(automationActionId(runId));
  const [base, stored] = await Promise.all([
    readRunBase(runId),
    readBundles(runId),
  ]);
  if (!base || !stored) return null;
  return countResult(
    base,
    [...stored.proposals.values()],
    items.map((item) =>
      item.key === ended?.key ? { ...ended, updatedAt: Date.now() } : item,
    ),
  );
}

export async function saveRunResult(
  runId: string,
  ended?: Pick<Outcome, "key" | "state">,
): Promise<void> {
  const result = await readRunResult(runId, ended);
  if (result) await saveLastRun(result);
}

/**
 * The last run as it is now. The last parts of an action can end at the same moment, each seeing the other one work, and
 * a stopped worker saves nothing, so a saved "running" is never the truth by itself.
 */
export async function currentRun(
  saved: AutomationRun | null,
): Promise<AutomationRun | null> {
  if (saved?.status !== "running") return saved;
  return (
    (await readRunResult(saved.runId)) ?? {
      ...saved,
      status: "partial",
      finishedAt: saved.startedAt,
    }
  );
}
