import "server-only";

import { randomUUID } from "node:crypto";
import { getPolandDateString } from "@/lib/datetime";
import { type Actor, authorize } from "@/server/auth/permissions";
import {
  RetryableError,
  sanitizeReason,
} from "@/server/background-actions/errors";
import {
  getAction,
  PERFORM_LIMIT_MS,
  personOf,
  publish,
  startBackgroundAction,
  watchdogMessage,
} from "@/server/background-actions/service";
import { AppError, logError } from "@/server/errors";
import { getInternalBaseUrl } from "@/server/jobs/internalBaseUrl";
import { getQstashClient } from "@/server/jobs/qstash";
import {
  addSkipped,
  chooseProposals,
  editedKeys,
  type Skipped,
} from "../rules/automation";
import { seasonOfDate } from "../rules/season";
import {
  type AutomationRun,
  type AutomationRunInput,
  automationActionId,
  type Proposal,
  parsePartItemKey,
  type SetBundleAutomationInput,
} from "../schemas";
import {
  claimLock,
  expirePreview,
  holdsLock,
  isCurrentPreview,
  queueLock,
  readAutomation,
  readPreview,
  readRunBase,
  releaseLock,
  removePreview,
  saveAutomationEnabled,
  saveLastRun,
  savePreview,
  saveRunBase,
} from "./automation-store";
import { settleAfterCheck } from "./issues";
import { publishOperation } from "./publish";
import { readProposals } from "./read-proposals";
import { saveRunResult } from "./run-result";
import { itemsOf } from "./start-publish";
import { createRunBundles, readBundles, type StoredBundles } from "./store";
import { readWork, refuseDuringRun, runWorks } from "./work";

const PAGE_HREF = "/admin-panel/offers/bundles";

/** Other work on bundles goes on. The route answers 500, so QStash delivers the message again. */
export class RunBusyError extends Error {
  constructor() {
    super("Other work on bundles goes on");
    this.name = "RunBusyError";
  }
}

type Trigger = AutomationRun["trigger"];

// ---------- The job ----------

/** QStash sends a message again this many times. "Uruchom teraz" has a person who waits for the answer. */
export const RUN_RETRIES = { night: 3, panel: 1 } as const;

/**
 * One delivery of a run: checks Allegro, chooses the models and saves them, then publishes at night or waits for a
 * person after "Uruchom teraz". A message delivered again goes on with what is saved, and the action of a run has one
 * id, so a run never publishes twice. Throws `RunBusyError`, or an `AppError` after `lastRun` is saved.
 * `skipped`: the night of a switched off automation. `last`: QStash will not send the message again.
 */
export async function runBundleAutomation(
  actor: Actor,
  { runId, trigger, last }: { runId: string; trigger: Trigger; last: boolean },
): Promise<{ skipped: boolean }> {
  authorize(actor, "panel.access");
  const startedAt = new Date().toISOString();
  const signal = AbortSignal.timeout(PERFORM_LIMIT_MS);
  const owner = randomUUID();
  const isOff = async () =>
    trigger === "night" && !(await readAutomation()).enabled;
  try {
    if (await isOff()) return { skipped: true };
    if (!(await claimLock(owner, runId))) throw new RunBusyError();
    try {
      // Again with the lock, which refuses a change of the switch: it could have been turned off a moment ago.
      if (await isOff()) return { skipped: true };
      await carryOut(actor, { owner, runId, trigger, startedAt, signal });
    } finally {
      // Only now may the page read the result. A lock that stays expires by itself.
      await releaseLock(owner).catch((error) =>
        logError("bundles.automation.release", error),
      );
    }
    return { skipped: false };
  } catch (error) {
    const busy = error instanceof RunBusyError;
    if (!busy) logError("bundles.automation.run", error);
    const reason = busy ? BUSY : sentenceOf(error);
    if (trigger === "panel" && !last) {
      // The page goes on showing the check until the next delivery, in a few seconds.
      await queueLock(runId).catch((queueing) =>
        logError("bundles.automation.queueLock", queueing),
      );
    } else if ((!busy || last) && (await nothingStarted(runId))) {
      await saveLastRun({
        runId,
        trigger,
        startedAt,
        finishedAt: new Date().toISOString(),
        season: seasonOfDate(getPolandDateString()),
        status: "failed",
        created: null,
        removed: null,
        unpublishedModels: null,
        skipped: null,
        skippedModels: [],
        error: reason,
      }).catch((saving) => logError("bundles.automation.saveLastRun", saving));
    }
    throw busy ? error : new AppError("EXTERNAL", reason);
  }
}

export const BUSY = "Automat nie ruszył, bo trwała inna praca na zestawach.";

/**
 * The run surely changed nothing, so "failed" is true for it, and no other run works whose result it would hide. Not
 * known counts as no.
 */
async function nothingStarted(runId: string): Promise<boolean> {
  try {
    if (await getAction(automationActionId(runId))) return false;
    return !runWorks(await readWork());
  } catch (error) {
    logError("bundles.automation.nothingStarted", error);
    return false;
  }
}

function sentenceOf(error: unknown): string {
  const reason =
    error instanceof RetryableError
      ? error.reason
      : error instanceof AppError
        ? error.message
        : "Nie udało się sprawdzić ofert i zestawów.";
  const clean = sanitizeReason(reason);
  return /[.!?…]$/.test(clean) ? clean : `${clean}.`;
}

async function carryOut(
  actor: Actor,
  run: {
    owner: string;
    runId: string;
    trigger: Trigger;
    startedAt: string;
    signal: AbortSignal;
  },
): Promise<void> {
  const { owner, runId, trigger } = run;
  if (await getAction(automationActionId(runId))) {
    // An earlier delivery started the publishing, and perhaps could not say so.
    await requireWatchdog(runId);
    await saveRunResult(runId);
    return;
  }
  const earlier = await readRunBase(runId);
  if (earlier?.finishedAt) return;

  const { manualCheck, parts } = await readWork();
  if (manualCheck || Object.keys(parts).length > 0) throw new RunBusyError();

  let base = earlier;
  let stored = await readBundles(runId);
  if (!base || !stored) {
    base = await check(actor, run);
    stored = await readBundles(runId);
    if (base.finishedAt) return;
    if (!stored) throw unreadable();
  }
  if (trigger === "night") {
    // Somebody started a check meanwhile. The next delivery goes on from here.
    if ((await readWork()).manualCheck) throw new RunBusyError();
    if (!(await holdsLock(owner))) throw new RunBusyError();
    await publishRun(actor, base, stored);
    await requireWatchdog(runId);
    return;
  }
  await savePreview({
    runId,
    preparedAt: stored.check.finishedAt,
    by: stored.check.by,
  });
}

/**
 * The engine only logs a failed send of the messages, because an open page or the watchdog sends them again. At night
 * there is no page, and the message of the watchdog can be lost with the others, so it has to be sent for sure: a
 * failure here makes QStash deliver the run again. One that has arrived already is not doubled.
 */
async function requireWatchdog(runId: string): Promise<void> {
  const action = await getAction(automationActionId(runId));
  if (action?.state !== "running") return;
  await publish([watchdogMessage(action, Date.now())], { swallow: false });
}

/** Reads Allegro and saves the snapshot. With nothing to publish it saves the result and no snapshot. */
async function check(
  actor: Actor,
  { owner, runId, trigger, startedAt, signal }: Parameters<typeof carryOut>[1],
): Promise<AutomationRun> {
  const season = seasonOfDate(getPolandDateString());
  const read = await readProposals(season, signal);
  // The read may have outlived the lock, and the next delivery works now.
  if (!(await holdsLock(owner))) throw new RunBusyError();
  await settleAfterCheck(read.evidence).catch((error) =>
    logError("bundles.settleAfterCheck", error),
  );

  const { edited, active } = await readExcluded(runId);
  const { chosen, ...left } = chooseProposals(read.proposals, {
    today: getPolandDateString(new Date(read.check.finishedAt)),
    edited,
    active,
  });
  console.log(
    `[bundles.automation] trigger=${trigger} proposals=${read.proposals.length} older=${read.proposals.filter(({ list }) => list === "older").length} chosen=${chosen.length} skipped=${JSON.stringify(left.skipped)}`,
  );
  const base: AutomationRun = {
    runId,
    trigger,
    startedAt,
    finishedAt: null,
    season,
    status: "running",
    created: 0,
    removed: 0,
    unpublishedModels: 0,
    ...left,
    error: null,
  };

  // The preview of an older run is not true any more.
  await expirePreview();
  if (chosen.length === 0) {
    const waiting = trigger === "panel" ? await readPreview() : null;
    if (waiting) await removePreview(waiting.runId);
    return saveNothingToDo(base);
  }
  const named = new Set(
    chosen.flatMap(({ slots }) => slots.flatMap((slot) => slot.modelKeys)),
  );
  // Before the snapshot: a delivery that finds the snapshot needs it.
  await saveRunBase(base);
  const created = await createRunBundles({
    check: {
      ...read.check,
      brokenBundles: [],
      id: runId,
      by: await personOf(actor),
    },
    proposals: chosen,
    candidates: read.candidates.filter(({ key }) => named.has(key)),
  });
  // It is there, but `readBundles` could not read it.
  if (!created) throw unreadable();
  return base;
}

const unreadable = () =>
  new AppError("EXTERNAL", "Nie udało się odczytać danych tego przebiegu.");

/** The base with an end tells a message delivered again that there is nothing more to do. */
async function saveNothingToDo(base: AutomationRun): Promise<AutomationRun> {
  const result: AutomationRun = {
    ...base,
    status: "done",
    finishedAt: new Date().toISOString(),
  };
  await saveLastRun(result);
  await saveRunBase(result);
  return result;
}

// ---------- Publishing ----------

/** Models that the automation must leave alone now. `active`: another action has a part of them. */
async function readExcluded(
  runId: string,
): Promise<{ edited: Set<string>; active: Set<string> }> {
  const [{ parts }, panel] = await Promise.all([readWork(), readBundles()]);
  return {
    edited: editedKeys(panel?.proposals.values() ?? []),
    active: new Set(
      Object.entries(parts)
        .filter(([, actionId]) => actionId !== automationActionId(runId))
        .map(([itemKey]) => parsePartItemKey(itemKey).key),
    ),
  };
}

/** Every turn another part may have been taken. More would mean that something else is wrong. */
const MAX_STARTS = 5;

/**
 * Starts the publishing of a snapshot. It can only get smaller than the snapshot: without the models corrected since the
 * check and those with a part in another action: the numbers of parts can differ. Nothing left: saves the result.
 */
async function publishRun(
  actor: Actor,
  base: AutomationRun,
  { proposals }: StoredBundles,
): Promise<void> {
  const { runId } = base;
  for (let start = 1; ; start++) {
    const { edited, active } = await readExcluded(runId);
    const chosen: Proposal[] = [];
    let left: Skipped = {
      skipped: base.skipped ?? {
        edited: 0,
        partial: 0,
        categories: 0,
        active: 0,
      },
      skippedModels: base.skippedModels,
    };
    const items = [...proposals.values()].flatMap((proposal) => {
      const { key, model } = proposal;
      if (edited.has(key)) {
        left = addSkipped(left, { key, name: model.name, reason: "edited" });
        return [];
      }
      if (active.has(key)) {
        left = addSkipped(left, { key, name: model.name, reason: "active" });
        return [];
      }
      chosen.push(proposal);
      return itemsOf(proposal);
    });
    const started = { ...base, ...left };
    if (items.length === 0) {
      await saveNothingToDo(started);
      return;
    }
    await saveRunBase(started);
    try {
      await startBackgroundAction(actor, publishOperation, {
        id: automationActionId(runId),
        title: "Automat zestawów obuwia",
        items,
        settings: {
          checkId: runId,
          runId,
          versions: Object.fromEntries(
            chosen.map(({ key, version }) => [key, version]),
          ),
          withAutomatic: chosen
            .filter(({ automaticBundles }) => automaticBundles.length > 0)
            .map(({ key }) => key),
        },
        href: PAGE_HREF,
      });
      break;
    } catch (error) {
      // Another action took a part a moment ago: the next turn leaves it out.
      const taken = error instanceof AppError && error.code === "CONFLICT";
      if (!taken || start === MAX_STARTS) throw error;
    }
  }
  // It works now. A failure here must not look like a failed run: every part saves the result again.
  await saveRunResult(runId).catch((error) =>
    logError("bundles.automation.saveLastRun", error),
  );
}

// ---------- The panel ----------

/** Refuses while a run works. */
export async function setBundleAutomation(
  actor: Actor,
  { enabled }: SetBundleAutomationInput,
): Promise<void> {
  authorize(actor, "panel.access");
  await refuseDuringRun();
  await saveAutomationEnabled(actor, enabled);
}

async function refuseDuringWork(): Promise<void> {
  await refuseDuringRun();
  const { manualCheck, parts } = await readWork();
  if (manualCheck || Object.keys(parts).length > 0)
    throw new AppError(
      "CONFLICT",
      manualCheck
        ? "Trwa przygotowywanie propozycji. Poczekaj na koniec."
        : "Trwa publikacja zestawów. Poczekaj na koniec.",
    );
}

/**
 * "Uruchom teraz", and "Ponów" in the background actions: queues the check of a run. Changes nothing on Allegro. Refuses
 * while any work on bundles goes on.
 */
export async function startAutomationRun(
  actor: Actor,
): Promise<{ runId: string }> {
  authorize(actor, "panel.access");
  await refuseDuringWork();
  const runId = randomUUID();
  if (!(await queueLock(runId)))
    throw new AppError(
      "CONFLICT",
      "Trwa przebieg automatu zestawów. Poczekaj na koniec.",
    );
  try {
    await getQstashClient().publishJSON({
      url: `${getInternalBaseUrl()}/api/jobs/bundles`,
      body: { runId },
      retries: RUN_RETRIES.panel,
      timeout: "5m",
    });
  } catch (error) {
    logError("bundles.startAutomationRun", error);
    // Frees only the queued lock: a message that arrived after all keeps the one it took.
    await releaseLock(runId);
    throw new AppError("EXTERNAL", "Nie udało się uruchomić automatu.");
  }
  return { runId };
}

/** Somebody else confirmed or cancelled the same preview a moment ago. */
const decided = () =>
  new AppError(
    "CONFLICT",
    "Ktoś już zdecydował o tym przebiegu. Odśwież stronę.",
  );

/** Starts the publishing of the previewed run. Refuses a preview that is not current. One preview starts one action. */
export async function confirmAutomationRun(
  actor: Actor,
  { runId }: AutomationRunInput,
): Promise<void> {
  authorize(actor, "panel.access");
  const preview = await readPreview();
  // The same click sent again.
  if (await getAction(automationActionId(runId))) return;
  const [base, stored] = await Promise.all([
    readRunBase(runId),
    readBundles(runId),
  ]);
  if (
    preview?.runId !== runId ||
    !isCurrentPreview(preview) ||
    !base ||
    !stored
  )
    throw new AppError(
      "CONFLICT",
      "Ten podgląd jest już nieaktualny. Uruchom automat jeszcze raz.",
    );
  await refuseDuringWork();
  if (!(await removePreview(runId))) throw decided();
  // The publishing starts now: a run that failed after the check is older than it.
  await publishRun(
    actor,
    { ...base, startedAt: new Date().toISOString() },
    stored,
  );
}

/** Forgets the preview. The last result stays. Refuses when it is too late, so nobody is told that nothing changed. */
export async function cancelAutomationRun(
  actor: Actor,
  { runId }: AutomationRunInput,
): Promise<void> {
  authorize(actor, "panel.access");
  if (await removePreview(runId)) return;
  if (await getAction(automationActionId(runId)))
    throw new AppError(
      "CONFLICT",
      "Publikacja już ruszyła, więc nie można jej anulować.",
    );
  throw decided();
}
