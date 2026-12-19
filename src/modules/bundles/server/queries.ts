import "server-only";

import { getPolandDateString } from "@/lib/datetime";
import { type Actor, authorize } from "@/server/auth/permissions";
import {
  getActiveItems,
  getFailedActions,
} from "@/server/background-actions/service";
import { byNewest } from "../rules/pick";
import { seasonOfDate } from "../rules/season";
import {
  type BundlesView,
  CHECK_ITEM_KEY,
  CHECK_OPERATION_TYPE,
  CheckSettingsSchema,
  PUBLISH_OPERATION_TYPE,
} from "../schemas";
import { readBundles } from "./store";

export { getBundleAutomationView } from "./automation-view";

const DAY_MS = 86_400_000;

/** The data of the page "Zestawy obuwia". Calls neither Allegro nor Firestore. */
export async function getBundlesView(actor: Actor): Promise<BundlesView> {
  authorize(actor, "panel.access");

  // The locks before the data: a check that has released its lock has already saved.
  const [checking, publishing] = await Promise.all([
    getActiveItems(CHECK_OPERATION_TYPE),
    getActiveItems(PUBLISH_OPERATION_TYPE),
  ]);
  const [stored, failed] = await Promise.all([
    readBundles(),
    getFailedActions(CHECK_OPERATION_TYPE),
  ]);
  const now = Date.now();
  const defaultSeason = seasonOfDate(getPolandDateString(new Date(now)));

  return {
    defaultSeason,
    check: stored?.check ?? null,
    checkState: checking[CHECK_ITEM_KEY]
      ? { status: "running" }
      : lastFailure(),
    proposals: [...(stored?.proposals.values() ?? [])]
      .filter((proposal) => proposal.parts.some((part) => !part.published))
      .sort((a, b) => byNewest(a.model, b.model)),
    candidates: stored?.candidates ?? [],
    publishingItemKeys: Object.keys(publishing),
  };

  function lastFailure(): BundlesView["checkState"] {
    // Without proposals: a failure older than their lifetime may be older than checks that went well and expired.
    const since = stored ? Date.parse(stored.check.finishedAt) : now - DAY_MS;
    // By the start: the "Ponów" of an old check fails late, but says nothing about the proposals made after it.
    const [last] = failed
      .filter((action) => action.startedAt > since)
      .sort((a, b) => b.startedAt - a.startedAt);
    if (!last) return { status: "idle" };
    const settings = CheckSettingsSchema.safeParse(last.settings);
    return {
      status: "failed",
      failedAt: new Date(last.finishedAt ?? last.progressAt).toISOString(),
      season: settings.success ? settings.data.season : defaultSeason,
    };
  }
}
