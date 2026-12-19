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
  startBackgroundAction,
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
import { readWork, refuseDuringRun } from "./work";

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

/**
 * One delivery of a run: checks Allegro, chooses the models and saves them, then publishes at night or waits for a
 * person after "Uruchom teraz". A message delivered again goes on with what is saved, and the action of a run has one
 * id, so a run never publishes twice. Throws `RunBusyError`, or an `AppError` after `lastRun` is saved.
 * `skipped`: the night of a switched off automation.
 */
export async function runBundleAutomation(
  actor: Actor,
  { runId, trigger }: { runId: string; trigger: Trigger },
): Promise<{ skipped: boolean }> {
  authorize(actor, "panel.access");
  const startedAt = new Date().toISOString();
  const signal = AbortSignal.timeout(PERFORM_LIMIT_MS);
  const owner = randomUUID();
  try {
    if (trigger === "night" && !(await readAutomation()).enabled)
      return { skipped: true };
    if (!(await claimLock(owner, runId))) throw new RunBusyError();
    try {
      await carryOut(actor, { owner, runId, trigger, startedAt, signal });
    } finally {
      // Only now may the page read the result. A lock that stays expires by itself.
      await releaseLock(owner).catch((error) =>
        logError("bundles.automation.release", error),
      );
    }
    return { skipped: false };
  } catch (error) {
    if (error instanceof RunBusyError) throw error;
    logError("bundles.automation.run", error);
    const reason = sentenceOf(error);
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
    throw new AppError("EXTERNAL", reason);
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
    return;
  }
  await savePreview({
    runId,
    preparedAt: stored.check.finishedAt,
    by: stored.check.by,
  });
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
    active: modelsOf(active),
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

/** What the automation must leave alone now. `active`: item keys of other actions. */
async function readExcluded(
  runId: string,
): Promise<{ edited: Set<string>; active: Set<string> }> {
  const [{ parts }, panel] = await Promise.all([readWork(), readBundles()]);
  return {
    edited: editedKeys(panel?.proposals.values() ?? []),
    active: new Set(
      Object.entries(parts)
        .filter(([, actionId]) => actionId !== automationActionId(runId))
        .map(([itemKey]) => itemKey),
    ),
  };
}

const modelsOf = (itemKeys: Iterable<string>): Set<string> =>
  new Set([...itemKeys].map((itemKey) => parsePartItemKey(itemKey).key));

/** Every turn another part may have been taken. More would mean that something else is wrong. */
const MAX_STARTS = 5;

/**
 * Starts the publishing of a snapshot. It can only get smaller than the snapshot: without the models corrected since the
 * check and the parts that another action has. Nothing left: saves the result.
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
        left = addSkipped(left, model.name, "edited");
        return [];
      }
      const all = itemsOf(proposal);
      const free = all.filter((item) => !active.has(item.key));
      if (free.length < all.length)
        left = addSkipped(left, model.name, "active");
      if (free.length > 0) chosen.push(proposal);
      return free;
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
      retries: 3,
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

/** Starts the publishing of the previewed run. Refuses a preview that is not current. A double click starts one action. */
export async function confirmAutomationRun(
  actor: Actor,
  { runId }: AutomationRunInput,
): Promise<void> {
  authorize(actor, "panel.access");
  // The preview before the action: it goes only after the action is there, so a second click finds one of them.
  const preview = await readPreview();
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
  try {
    await refuseDuringWork();
  } catch (error) {
    // The work can be the first click of two.
    if (await getAction(automationActionId(runId))) return;
    throw error;
  }
  await publishRun(actor, base, stored);
  await removePreview(runId);
}

/** Forgets the preview. The last result stays. Gone already: does nothing. */
export async function cancelAutomationRun(
  actor: Actor,
  { runId }: AutomationRunInput,
): Promise<void> {
  authorize(actor, "panel.access");
  await removePreview(runId);
}
