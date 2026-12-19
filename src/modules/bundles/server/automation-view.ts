import "server-only";

import { addCalendarDays, getPolandDateString } from "@/lib/datetime";
import { type Actor, authorize } from "@/server/auth/permissions";
import { getAction } from "@/server/background-actions/service";
import { logError } from "@/server/errors";
import { seasonOfDate } from "../rules/season";
import {
  type AutomationPreview,
  type AutomationRun,
  type AutomationState,
  type BundleAutomationView,
  isAutomationAction,
  type Proposal,
} from "../schemas";
import {
  isCurrentPreview,
  readAutomation,
  readPreview,
  readRunBase,
} from "./automation-store";
import { readIssues } from "./issues";
import { currentRun } from "./run-result";
import { readBundles } from "./store";
import { readWork } from "./work";

const NIGHT_HOUR = 4;

/** A part that cannot be read is null and does not take the others with it. */
async function orNull<T>(name: string, read: Promise<T>): Promise<T | null> {
  try {
    return await read;
  } catch (error) {
    logError(`bundles.automation.${name}`, error);
    return null;
  }
}

/** The automation part of the page. Does not call Allegro. A part that cannot be read is null. */
export async function getBundleAutomationView(
  actor: Actor,
): Promise<BundleAutomationView> {
  authorize(actor, "panel.access");
  const now = new Date();
  const today = getPolandDateString(now);
  const hour = Number(
    now.toLocaleString("en-US", {
      timeZone: "Europe/Warsaw",
      hour: "numeric",
      hourCycle: "h23",
    }),
  );
  const nextNight = hour < NIGHT_HOUR ? "today" : "tomorrow";

  // The state before the result: what has released its lock has already saved, so "idle" never shows an older result.
  const state = await orNull("state", readAutomationState());
  const settings = await orNull("settings", readSettings());
  const issues = await orNull(
    "issues",
    readIssues({
      // Not known: better no promise that the next night will try.
      enabled: settings?.enabled ?? false,
      nextNight: nextNight === "today" ? today : addCalendarDays(today, 1),
      partlyCovered: new Set(
        settings?.lastRun?.skippedModels
          .filter(({ reason }) => reason === "partial")
          .map(({ key }) => key),
      ),
    }),
  );
  return { season: seasonOfDate(today), nextNight, settings, state, issues };
}

async function readSettings(): Promise<BundleAutomationView["settings"]> {
  const { enabled, lastRun } = await readAutomation();
  const current = await orNull("lastRun", currentRun(lastRun));
  return { enabled, lastRun: current ?? lastRun };
}

async function readAutomationState(): Promise<AutomationState> {
  const { checking, manualCheck, parts } = await readWork();
  if (checking) return { status: "checking" };

  const actionIds = [...new Set(Object.values(parts))];
  const runs = await Promise.all(
    actionIds.filter(isAutomationAction).map(getAction),
  );
  const [run] = runs
    .filter((action) => action !== null)
    .sort((a, b) => b.startedAt - a.startedAt);
  if (run) {
    const { waiting, running, retrying } = run.counts;
    return {
      status: "publishing",
      finished: run.total - waiting - running - retrying,
      total: run.total,
    };
  }
  if (actionIds.length > 0) return { status: "manual", work: "publish" };
  if (manualCheck) return { status: "manual", work: "check" };

  const preview = await readPreview();
  if (!preview) return { status: "idle" };
  if (!isCurrentPreview(preview)) return { status: "expired" };
  const [stored, base] = await Promise.all([
    readBundles(preview.runId),
    readRunBase(preview.runId),
  ]);
  return stored && base
    ? {
        status: "ready",
        preview: previewOf(base, [...stored.proposals.values()]),
      }
    : { status: "expired" };
}

function previewOf(
  { runId, skipped }: AutomationRun,
  proposals: Proposal[],
): AutomationPreview {
  const automatic = proposals.flatMap((proposal) => proposal.automaticBundles);
  const inRun = new Set<string | null>(proposals.map(({ key }) => key));
  return {
    runId,
    bundles: proposals.flatMap(({ parts }) => parts).length,
    models: proposals.length,
    removals: new Set(automatic.map(({ id }) => id)).size,
    otherModels: [
      ...new Set(
        automatic
          .flatMap(({ otherModels }) => otherModels)
          .filter(({ key }) => !inRun.has(key))
          .map(({ name }) => name),
      ),
    ],
    skipped: Object.values(skipped ?? {}).reduce((sum, n) => sum + n, 0),
  };
}
