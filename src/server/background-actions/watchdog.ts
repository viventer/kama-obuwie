import "server-only";

import { randomUUID } from "node:crypto";
import { logError } from "@/server/errors";
import { needsCheck } from "./run-item";
import {
  CLAIM_MS,
  itemMessage,
  publish,
  STALL_MS,
  WATCHDOG_INTERVAL_MS,
  watchdogMessage,
} from "./service";
import {
  type ActionRef,
  claimItem,
  type ItemOutcome,
  purgeOldActions,
  readItems,
  readSummaries,
  readSummary,
  saveItemResult,
} from "./store";
import type { ActionItem, BackgroundOperation, JobMessage } from "./types";

/** A retry whose time has passed by this much lost its message. */
const RETRY_GRACE_MS = 2 * 60_000;
const STALLED_REASON =
  "Brak postępu przez godzinę, więc akcja została zakończona.";
const UNAVAILABLE_REASON = "Ta operacja nie jest już dostępna.";

/**
 * The delayed check of an action, every 15 minutes until it ends: sends again what got stuck and ends an action
 * without progress for an hour. Also removes old finished actions. Throws only when the next check cannot be sent, so
 * QStash delivers this one again.
 */
export async function runWatchdog(
  operation: BackgroundOperation,
  message: Extract<JobMessage, { kind: "watchdog" }>,
): Promise<void> {
  const now = Date.now();
  try {
    await purgeOldActions(now);
  } catch (error) {
    logError("backgroundActions.purge", error);
  }
  const summaries = await readSummaries();
  const summary = summaries.find((s) => s.id === message.actionId);
  if (summary?.state !== "running") return;
  const ref: ActionRef = { id: summary.id, type: summary.type };

  // Actions of one type share the QStash queue: one waiting behind another that progresses is not stuck.
  const lastProgress = Math.max(
    ...summaries
      .filter((s) => s.type === summary.type && s.state === "running")
      .map((s) => s.progressAt),
  );
  const items = await readItems(summary.id);
  if (now - lastProgress >= STALL_MS) {
    await endStalled(operation, ref, items, now);
    if ((await readSummary(summary.id))?.state !== "running") return;
  } else {
    const overdue = items.filter((item) => isOverdue(item, now));
    await publish(
      overdue.map((item) =>
        itemMessage(ref, operation, item.key, `watchdog:${now}`),
      ),
      { swallow: false },
    );
  }
  await publish([watchdogMessage(ref, now)], { swallow: false });
}

/** The message of the item did not arrive or its worker died. A spare message is harmless: the claim stops it. */
function isOverdue(item: ActionItem, now: number): boolean {
  switch (item.state) {
    case "running":
      return (item.deadline ?? 0) <= now;
    case "waiting":
      return now - item.updatedAt >= WATCHDOG_INTERVAL_MS;
    case "retrying":
      return (item.nextAttemptAt ?? 0) + RETRY_GRACE_MS <= now;
    default:
      return false;
  }
}

/**
 * Ends the items of a stuck action (spec §5.2): not performed ones fail with a transient error, uncertain ones need a
 * check when a repeat is risky.
 */
async function endStalled(
  operation: BackgroundOperation,
  ref: ActionRef,
  items: ActionItem[],
  now: number,
): Promise<void> {
  await endActiveItems(ref, items, now, (item) =>
    // Set after an unknown outcome, a taken-over claim or a manual retry: the item may have been done.
    item.verifyFirst && operation.repeatRisk
      ? needsCheck(operation, item)
      : { state: "transient_error", reason: STALLED_REASON },
  );
}

/**
 * A message of a type that is no longer in the registry (removed, or the test operation in production): the active
 * items of its action fail with a transient error. The checks of the action go on only while a worker still holds an
 * item; then they stop.
 */
export async function endUnavailable(message: JobMessage): Promise<void> {
  const ref: ActionRef = { id: message.actionId, type: message.type };
  const now = Date.now();
  const busy = await endActiveItems(ref, await readItems(ref.id), now, () => ({
    state: "transient_error",
    reason: UNAVAILABLE_REASON,
  }));
  if (message.kind === "watchdog" && busy > 0)
    await publish([watchdogMessage(ref, now)], { swallow: false });
}

/**
 * Ends the waiting, retrying and running items. Each one is claimed first, so a worker that is still in it keeps it.
 * Returns how many such items stay with their workers.
 */
async function endActiveItems(
  ref: ActionRef,
  items: ActionItem[],
  now: number,
  outcomeOf: (item: ActionItem) => ItemOutcome,
): Promise<number> {
  let busy = 0;
  for (const item of items) {
    if (!["waiting", "retrying", "running"].includes(item.state)) continue;
    const claimId = randomUUID();
    const claim = await claimItem(ref, item.key, {
      now,
      deadline: now + CLAIM_MS,
      claimId,
    });
    // An early retry stays: its own message or the next check comes back for it.
    if (claim.status === "busy" || claim.status === "early") busy += 1;
    if (claim.status !== "claimed") continue;
    await saveItemResult(
      ref,
      item.key,
      outcomeOf(claim.item),
      { claimId },
      now,
    );
  }
  return busy;
}
