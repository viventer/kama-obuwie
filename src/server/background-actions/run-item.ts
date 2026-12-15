import "server-only";

import { randomUUID } from "node:crypto";
import { z } from "zod";
import { logError } from "@/server/errors";
import { DataError, RetryableError, sanitizeReason } from "./errors";
import {
  CLAIM_MS,
  itemMessage,
  MAX_ATTEMPTS,
  PERFORM_LIMIT_MS,
  publish,
  RETRY_DELAYS_MS,
} from "./service";
import {
  type ActionRef,
  claimItem,
  type ItemOutcome,
  type SaveResult,
  saveItemResult,
} from "./store";
import type {
  ActionItem,
  BackgroundOperation,
  JobMessage,
  OperationContext,
  PerformResult,
  VerifyResult,
} from "./types";

/** The body of a QStash message to `POST /api/jobs/background-actions`. */
export const JobMessageSchema = z.discriminatedUnion("kind", [
  z.object({
    kind: z.literal("item"),
    actionId: z.string().min(1),
    type: z.string().min(1),
    key: z.string().min(1),
  }),
  z.object({
    kind: z.literal("watchdog"),
    actionId: z.string().min(1),
    type: z.string().min(1),
  }),
]) satisfies z.ZodType<JobMessage>;

const NO_ANSWER = "Usługa nie odpowiedziała.";
const UNKNOWN_OUTCOME = "Nie wiadomo, czy to się wykonało.";
const NO_ANSWER_AFTER_ALL = `Brak odpowiedzi po ${MAX_ATTEMPTS} próbach.`;

/**
 * One attempt at one item (implementation.md §5, S1 rules 1–5): claim (the intent, so a second message does nothing),
 * `verify` when the previous outcome is unknown, `perform` within 4 minutes, save the outcome with the claim, send the
 * next attempt. Every outcome of the operation is saved; only a failure of Redis or QStash throws.
 */
export async function runItem(
  operation: BackgroundOperation,
  message: Extract<JobMessage, { kind: "item" }>,
): Promise<void> {
  const ref: ActionRef = { id: message.actionId, type: message.type };
  const claimId = randomUUID();
  const now = Date.now();
  const claim = await claimItem(ref, message.key, {
    now,
    deadline: now + CLAIM_MS,
    claimId,
  });
  if (claim.status !== "claimed") return;

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), PERFORM_LIMIT_MS);
  let outcome: ItemOutcome;
  try {
    outcome = await attempt(
      operation,
      claim.item,
      claim.summary.author,
      claim.settings,
      ref,
      controller.signal,
    );
  } finally {
    clearTimeout(timer);
  }

  const saved = await saveItemResult(
    ref,
    message.key,
    outcome,
    { claimId },
    Date.now(),
  );
  // Rejected: the claim expired and another worker took the item over, or a person retried it. Theirs wins.
  if (saved.status !== "saved") return;
  if (outcome.state === "retrying" && outcome.nextAttemptAt) {
    await publish(
      [
        itemMessage(
          ref,
          operation,
          message.key,
          // One claim sends one next attempt; attempts count from 0 again after a retry or "Uruchom pominięte".
          `attempt:${claimId}`,
          outcome.nextAttemptAt - Date.now(),
        ),
      ],
      // The item waits as `retrying`; the watchdog sends it again when its time has passed.
      { swallow: true },
    );
  }
  await finishAction(operation, saved, claim.settings);
}

async function attempt(
  operation: BackgroundOperation,
  item: ActionItem,
  author: OperationContext<unknown>["author"],
  rawSettings: unknown,
  ref: ActionRef,
  signal: AbortSignal,
): Promise<ItemOutcome> {
  const settings = operation.settings.safeParse(rawSettings);
  if (!settings.success) {
    logError("backgroundActions.settings", settings.error, ref.type);
    return {
      state: "data_error",
      reason: "Ustawienia tej akcji są nieaktualne. Zleć ją od nowa.",
    };
  }
  const context: OperationContext<unknown> = {
    actionId: ref.id,
    author,
    settings: settings.data,
    signal,
    attempt: Math.min(item.attempts, MAX_ATTEMPTS),
    decidedBy: item.decidedBy,
  };

  if (item.verifyFirst) {
    const verified = await safeVerify(operation, item, context, ref);
    if (verified.status === "done") return success(verified.result);
    // A person said "Nie wykonało się, ponów": the first verify after it does not stop (S1 rule 10).
    const decided = item.decidedBy !== undefined && item.attempts === 1;
    if (verified.status === "unknown" && operation.repeatRisk && !decided)
      return needsCheck(operation, item);
  }
  // A worker took over an expired claim of the last attempt: verified above, never performed again.
  if (item.attempts > MAX_ATTEMPTS)
    return { state: "transient_error", reason: NO_ANSWER_AFTER_ALL };

  try {
    return success(
      await untilAborted(operation.perform(item, context), signal),
    );
  } catch (error) {
    if (error instanceof DataError) {
      return {
        state: "data_error",
        reason: sanitizeReason(error.reason),
        fix: error.fix,
      };
    }
    if (error instanceof RetryableError)
      return notDone(item, sanitizeReason(error.reason));
    logError("backgroundActions.perform", error, ref.type);
    return unknownOutcome(operation, item, context, ref);
  }
}

/** The operation surely did not happen: the next attempt after 1 and 5 minutes, then a transient error. */
function notDone(item: ActionItem, reason: string): ItemOutcome {
  const delay = RETRY_DELAYS_MS[item.attempts - 1];
  if (item.attempts >= MAX_ATTEMPTS || delay === undefined)
    return { state: "transient_error", reason };
  return { state: "retrying", reason, nextAttemptAt: Date.now() + delay };
}

/**
 * Any other error, an abort or no answer. With attempts left the next one starts with `verify`, after the usual delay,
 * so the service has time to show the result. After the last one `verify` runs at once when there is time left.
 */
async function unknownOutcome(
  operation: BackgroundOperation,
  item: ActionItem,
  context: OperationContext<unknown>,
  ref: ActionRef,
): Promise<ItemOutcome> {
  if (item.attempts < MAX_ATTEMPTS)
    return { ...notDone(item, NO_ANSWER), verifyFirst: true };
  const verified: VerifyResult = context.signal.aborted
    ? { status: "unknown" }
    : await safeVerify(operation, item, context, ref);
  if (verified.status === "done") return success(verified.result);
  if (verified.status === "unknown" && operation.repeatRisk)
    return needsCheck(operation, item);
  return { state: "transient_error", reason: NO_ANSWER_AFTER_ALL };
}

/** A `verify` that throws or runs out of time answers "unknown". */
async function safeVerify(
  operation: BackgroundOperation,
  item: ActionItem,
  context: OperationContext<unknown>,
  ref: ActionRef,
): Promise<VerifyResult> {
  try {
    return await untilAborted(operation.verify(item, context), context.signal);
  } catch (error) {
    logError("backgroundActions.verify", error, ref.type);
    return { status: "unknown" };
  }
}

/** "Wymaga sprawdzenia": what is unknown, where to look and what a repeat risks. Only for operations with `repeatRisk`. */
export function needsCheck(
  operation: BackgroundOperation,
  item: ActionItem,
): ItemOutcome {
  const risk = operation.repeatRisk;
  if (!risk) return { state: "transient_error", reason: NO_ANSWER_AFTER_ALL };
  return {
    state: "needs_check",
    reason: UNKNOWN_OUTCOME,
    check: {
      serviceLabel: risk.serviceLabel,
      serviceHref: risk.serviceHref(item),
      ...(risk.serviceIn ? { serviceIn: risk.serviceIn } : {}),
      ...(risk.serviceFrom ? { serviceFrom: risk.serviceFrom } : {}),
      repeatRisk: risk.text,
      ...(operation.confirmManually
        ? { number: operation.confirmManually.field }
        : {}),
    },
  };
}

/** A success, with a warning when the operation left something to do. */
export function success(result: PerformResult): ItemOutcome {
  const { warning, text, href } = result;
  const itemResult = {
    ...(text ? { text } : {}),
    ...(href ? { href } : {}),
  };
  return {
    state: warning ? "warning" : "succeeded",
    ...(Object.keys(itemResult).length > 0 ? { result: itemResult } : {}),
    ...(warning ? { warning } : {}),
  };
}

/** The operation's promise, or a rejection when the signal aborts first: the worker must answer before Cloud Run stops it. */
function untilAborted<T>(promise: Promise<T>, signal: AbortSignal): Promise<T> {
  if (signal.aborted) return Promise.reject(signal.reason);
  return new Promise<T>((resolve, reject) => {
    const onAbort = () => reject(signal.reason);
    signal.addEventListener("abort", onAbort, { once: true });
    promise.then(
      (value) => {
        signal.removeEventListener("abort", onAbort);
        resolve(value);
      },
      (error: unknown) => {
        signal.removeEventListener("abort", onAbort);
        reject(error);
      },
    );
  });
}

/** After a save that ended the whole action with success: the operation's last step. Safe to run twice, so not locked. */
export async function finishAction(
  operation: BackgroundOperation,
  saved: Extract<SaveResult, { status: "saved" }>,
  rawSettings: unknown,
): Promise<void> {
  if (saved.summary.state !== "succeeded" || !operation.onFinished) return;
  const settings = operation.settings.safeParse(rawSettings);
  if (!settings.success) return;
  try {
    await operation.onFinished(saved.summary, {
      actionId: saved.summary.id,
      author: saved.summary.author,
      settings: settings.data,
      signal: AbortSignal.timeout(PERFORM_LIMIT_MS),
    });
  } catch (error) {
    logError("backgroundActions.onFinished", error, saved.summary.type);
  }
}
