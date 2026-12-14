import "server-only";

import { type Actor, authorize } from "@/server/auth/permissions";
import { DataError, sanitizeReason } from "@/server/background-actions/errors";
import {
  finishAction,
  JobMessageSchema,
  runItem,
  success,
} from "@/server/background-actions/run-item";
import {
  itemMessage,
  lockConflict,
  MAX_ATTEMPTS,
  PERFORM_LIMIT_MS,
  personOf,
  publish,
  watchdogMessage,
} from "@/server/background-actions/service";
import {
  type ActionRef,
  type ItemOutcome,
  markActionResolved,
  readItems,
  readSettings,
  readSummary,
  retryItems as retryStoredItems,
  SYSTEM_TYPE,
  saveItemResult,
  stopActionItems,
} from "@/server/background-actions/store";
import type {
  ActionItem,
  ActionSummary,
  BackgroundOperation,
  ItemState,
  OperationContext,
  Person,
  RetryOutcome,
} from "@/server/background-actions/types";
import { runWatchdog } from "@/server/background-actions/watchdog";
import { AppError, logError } from "@/server/errors";
import type {
  ActionInput,
  ConfirmItemInput,
  ItemInput,
  RetryItemsInput,
} from "../schemas";
import { getOperation, getSystemTask } from "./operations";

/** Every function takes `actor` first and calls `authorize(actor, "panel.access")`. Everybody may act on every action. */

/** "Ponów" (errors) and "Nie wykonało się, ponów" (needs check). Every one starts with `verify` and attempts from 1. */
const RETRY_FROM: ItemState[] = [
  "data_error",
  "transient_error",
  "needs_check",
];

/** "Ponów", "Ponów poprawione (N)" and "Nie wykonało się, ponów". */
export async function retryItems(
  actor: Actor,
  input: RetryItemsInput,
): Promise<RetryOutcome> {
  authorize(actor, "panel.access");
  const summary = await loadAction(input.actionId);
  if (summary.type === SYSTEM_TYPE) return rerunTask(actor, summary);
  return retry(actor, summary, input.keys, RETRY_FROM);
}

/** "Ponów nieudane": transient errors only, never data errors or "needs check". */
export async function retryFailed(
  actor: Actor,
  input: ActionInput,
): Promise<RetryOutcome> {
  authorize(actor, "panel.access");
  const summary = await loadAction(input.actionId);
  if (summary.type === SYSTEM_TYPE) return rerunTask(actor, summary);
  return retry(actor, summary, "all", ["transient_error"]);
}

/** "Wykonało się". A number that does not fit is an AppError and the item stays as it was. */
export async function confirmItem(
  actor: Actor,
  input: ConfirmItemInput,
): Promise<void> {
  authorize(actor, "panel.access");
  const { summary, operation, item, settings, rawSettings } = await loadItem(
    input,
    "needs_check",
    "Ten element nie czeka już na sprawdzenie. Odśwież listę.",
  );
  let outcome: ItemOutcome = { state: "succeeded" };
  const manual = operation.confirmManually;
  if (manual) {
    const number = (input.number ?? "").replace(/\s+/g, "");
    if (!number) throw new AppError("INVALID", `Wpisz: ${manual.field.label}.`);
    if (!new RegExp(manual.field.pattern).test(number))
      throw new AppError(
        "INVALID",
        `${manual.field.label} ma inny format: ${manual.field.format}.`,
      );
    outcome = success(
      await asUserError(() =>
        manual.confirm(item, number, context(summary, item, settings)),
      ),
    );
  }
  const saved = await saveDecision(
    summary,
    item,
    outcome,
    "needs_check",
    actor,
  );
  await finishAction(operation, saved, rawSettings);
}

/** The feature's button of a "succeeded with a warning" item. */
export async function resolveWarning(
  actor: Actor,
  input: ItemInput,
): Promise<void> {
  authorize(actor, "panel.access");
  const { summary, operation, item, settings, rawSettings } = await loadItem(
    input,
    "warning",
    "Ten element nie ma już ostrzeżenia. Odśwież listę.",
  );
  const resolve = operation.resolveWarning;
  if (!resolve)
    throw new AppError("INVALID", "Tego ostrzeżenia nie da się załatwić stąd.");
  await asUserError(() =>
    resolve.call(operation, item, context(summary, item, settings)),
  );
  const saved = await saveDecision(
    summary,
    item,
    { state: "succeeded", ...(item.result ? { result: item.result } : {}) },
    "warning",
    actor,
  );
  await finishAction(operation, saved, rawSettings);
}

/** "Zatrzymaj": skips the items that wait. Done and running ones stay. */
export async function stopAction(
  actor: Actor,
  input: ActionInput,
): Promise<void> {
  authorize(actor, "panel.access");
  const summary = await loadAction(input.actionId);
  refuseSystem(summary);
  const result = await stopActionItems(
    summary,
    await personOf(actor),
    Date.now(),
  );
  if (result.status === "missing") throw actionGone();
  // A second click, or the action ended meanwhile: nothing is left to stop.
  if (result.status === "not_running" && !result.summary.stopped)
    throw new AppError("CONFLICT", "Ta akcja już się zakończyła.");
}

/** "Uruchom pominięte". */
export async function runSkipped(
  actor: Actor,
  input: ActionInput,
): Promise<RetryOutcome> {
  authorize(actor, "panel.access");
  const summary = await loadAction(input.actionId);
  refuseSystem(summary);
  return retry(actor, summary, "all", ["skipped"], true);
}

/** "Oznacz jako załatwione": changes no item. */
export async function markResolved(
  actor: Actor,
  input: ActionInput,
): Promise<void> {
  authorize(actor, "panel.access");
  const result = await markActionResolved(
    input.actionId,
    await personOf(actor),
    Date.now(),
  );
  if (result.status === "missing") throw actionGone();
  if (result.status === "invalid_state" && result.summary.state !== "resolved")
    throw new AppError(
      "CONFLICT",
      "Jako załatwioną można oznaczyć tylko nieudaną akcję.",
    );
}

/**
 * A QStash message of `POST /api/jobs/background-actions`, already checked by its signature. Finds the operation in
 * the registry and runs the item or the watchdog. Throws only when the message should come again.
 */
export async function handleJob(body: unknown): Promise<void> {
  const message = JobMessageSchema.safeParse(body);
  if (!message.success) {
    // A message that does not fit will not fit next time either.
    logError("backgroundActions.job", message.error);
    return;
  }
  let operation: BackgroundOperation;
  try {
    operation = getOperation(message.data.type);
  } catch (error) {
    // E.g. the test operation in production: the message is dropped.
    logError("backgroundActions.job", error, message.data.type);
    return;
  }
  if (message.data.kind === "item") await runItem(operation, message.data);
  else await runWatchdog(operation, message.data);
}

// ---------- Helpers ----------

const actionGone = () =>
  new AppError("NOT_FOUND", "Tej akcji już nie ma na liście.");

async function loadAction(actionId: string): Promise<ActionSummary> {
  const summary = await readSummary(actionId);
  if (!summary) throw actionGone();
  return summary;
}

function refuseSystem(summary: ActionSummary): void {
  if (summary.type === SYSTEM_TYPE)
    throw new AppError(
      "INVALID",
      "Zadanie automatyczne można tylko ponowić albo oznaczyć jako załatwione.",
    );
}

async function retry(
  actor: Actor,
  summary: ActionSummary,
  keys: string[] | "all",
  from: ItemState[],
  runSkipped = false,
): Promise<RetryOutcome> {
  const operation = getOperation(summary.type);
  const ref: ActionRef = { id: summary.id, type: summary.type };
  const now = Date.now();
  const result = await retryStoredItems(ref, {
    keys,
    from,
    by: await personOf(actor),
    now,
    runSkipped,
  });
  if (result.status === "missing") throw actionGone();
  if (result.status === "conflict") throw lockConflict(result.name);
  if (result.retried.length > 0) {
    // The check of the action joins a chain that may still run (same deduplication id), or starts a new one.
    await publish(
      [
        ...result.retried.map((key) =>
          itemMessage(ref, operation, key, `retry:${now}`),
        ),
        watchdogMessage(ref, now),
      ],
      { swallow: true },
    );
  }
  return { retried: result.retried, alreadyActive: result.alreadyActive };
}

/** "Ponów" of an automatic task runs the whole task again. Its refusal, e.g. "already running", is shown as it is. */
async function rerunTask(
  actor: Actor,
  summary: ActionSummary,
): Promise<RetryOutcome> {
  const task = getSystemTask(summary.id.slice(`${SYSTEM_TYPE}:`.length));
  try {
    await task.rerun(actor);
  } catch (error) {
    if (error instanceof AppError) throw error;
    logError("backgroundActions.rerun", error, task.key);
    throw new AppError("EXTERNAL", "Nie udało się uruchomić zadania od nowa.");
  }
  const items = await readItems(summary.id);
  return { retried: items.map((item) => item.key), alreadyActive: [] };
}

async function loadItem(
  input: ItemInput,
  state: ItemState,
  stale: string,
): Promise<{
  summary: ActionSummary;
  operation: BackgroundOperation;
  item: ActionItem;
  /** Parsed by the operation's schema. */
  settings: unknown;
  rawSettings: unknown;
}> {
  const summary = await loadAction(input.actionId);
  refuseSystem(summary);
  const operation = getOperation(summary.type);
  const [items, rawSettings] = await Promise.all([
    readItems(summary.id),
    readSettings(summary.id),
  ]);
  const item = items.find((candidate) => candidate.key === input.key);
  if (!item) throw new AppError("NOT_FOUND", "Tego elementu nie ma w akcji.");
  if (item.state !== state) throw new AppError("CONFLICT", stale);
  const settings = operation.settings.safeParse(rawSettings);
  if (!settings.success)
    throw new AppError("INVALID", "Ustawienia tej akcji są nieaktualne.");
  return { summary, operation, item, settings: settings.data, rawSettings };
}

function context(
  summary: ActionSummary,
  item: ActionItem,
  settings: unknown,
): OperationContext<unknown> {
  return {
    actionId: summary.id,
    author: summary.author,
    settings,
    signal: AbortSignal.timeout(PERFORM_LIMIT_MS),
    attempt: Math.max(1, Math.min(item.attempts, MAX_ATTEMPTS)),
    decidedBy: item.decidedBy,
  };
}

/** Runs a call of the feature for a person: its data error is the message, anything else a generic one. */
async function asUserError<T>(call: () => Promise<T>): Promise<T> {
  try {
    return await call();
  } catch (error) {
    if (error instanceof AppError) throw error;
    if (error instanceof DataError)
      throw new AppError("INVALID", sanitizeReason(error.reason));
    logError("backgroundActions.manual", error);
    throw new AppError(
      "EXTERNAL",
      "Usługa nie odpowiedziała. Spróbuj ponownie za chwilę.",
    );
  }
}

/** A decision of a person, saved only while the item is still in the state it was decided in. */
async function saveDecision(
  summary: ActionSummary,
  item: ActionItem,
  outcome: ItemOutcome,
  state: ItemState,
  actor: Actor,
) {
  const by: Person = await personOf(actor);
  const saved = await saveItemResult(
    summary,
    item.key,
    outcome,
    { states: [state], by },
    Date.now(),
  );
  if (saved.status === "missing") throw actionGone();
  if (saved.status === "rejected")
    throw new AppError(
      "CONFLICT",
      "Ktoś inny zmienił już ten element. Odśwież listę.",
    );
  return saved;
}
