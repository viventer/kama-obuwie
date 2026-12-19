import "server-only";

import { createHash, randomUUID } from "node:crypto";
import { Client } from "@upstash/qstash";
import type { z } from "zod";
import { type Actor, authorize } from "@/server/auth/permissions";
import { getQstashEnv } from "@/server/env";
import { AppError, logError } from "@/server/errors";
import { adminDB } from "@/server/firebase";
import { getInternalBaseUrl } from "@/server/jobs/internalBaseUrl";
import {
  type ActionRef,
  addItemsToAction,
  claimDecision,
  createActionRecord,
  markActionResolved,
  readItems,
  readLocks,
  readSettings,
  readSummaries,
  readSummary,
  SYSTEM_PERSON,
  SYSTEM_TYPE,
  saveItemResult,
} from "./store";
import type {
  ActionItem,
  ActionSummary,
  BackgroundOperation,
  JobMessage,
  Person,
  StartActionInput,
} from "./types";

/** A claimed item belongs to its worker this long; then another worker may take it over and verify first. */
export const CLAIM_MS = 5 * 60_000;
/** One message works at most this long: Cloud Run stops a request after 5 minutes. */
export const PERFORM_LIMIT_MS = 4 * 60_000;
/** Attempts of one item, counted again from 1 after a manual retry. */
export const MAX_ATTEMPTS = 3;
/** The wait before attempt 2 and before attempt 3. */
export const RETRY_DELAYS_MS = [60_000, 300_000];
export const WATCHDOG_INTERVAL_MS = 15 * 60_000;
/** An action of a type in which nothing progressed for this long ends. */
export const STALL_MS = 60 * 60_000;

/**
 * Starts an action: checks access, locks the items, saves the action, then sends one QStash message per item.
 * The same `id` again returns the existing action. An item active or waiting for a check in another action: AppError
 * CONFLICT with its name,
 * and nothing starts.
 */
export async function startBackgroundAction<S extends z.ZodType>(
  actor: Actor,
  operation: BackgroundOperation<S>,
  input: StartActionInput<z.input<S>>,
): Promise<ActionSummary> {
  authorize(actor, "panel.access");
  const settings = operation.settings.parse(input.settings);
  const now = Date.now();
  const created = await createActionRecord({
    action: {
      id: input.id,
      type: operation.type,
      title: input.title,
      author: await personOf(actor),
      groups: input.groups,
      result: input.result,
      href: input.href,
    },
    items: input.items,
    settings,
    now,
  });
  if (created.status === "conflict") throw lockConflict(created.name);
  if (created.status === "exists") return created.summary;

  const ref = { id: input.id, type: operation.type };
  // The action is saved: a failed send only delays it, the watchdog sends again (implementation.md §5, S1 rule 7).
  await publish(
    [
      ...input.items.map((item) =>
        itemMessage(ref, operation, item.key, "start"),
      ),
      watchdogMessage(ref, now),
    ],
    { swallow: true },
  );
  return created.summary;
}

/**
 * For an action that grows, e.g. with every uploaded photo: creates the action with this id, or adds to it. New items
 * go to its end, finished ones run again and start with `verify`, active ones stay. Items that wait for a check, that a
 * person settles right now or that were skipped by "Zatrzymaj" are not started. The author, the title and the settings
 * stay those of the first call. An item of another action: AppError CONFLICT with its name, and nothing changes.
 */
export async function addActionItems<S extends z.ZodType>(
  actor: Actor,
  operation: BackgroundOperation<S>,
  input: Pick<
    StartActionInput<z.input<S>>,
    "id" | "title" | "items" | "settings"
  >,
): Promise<ActionSummary> {
  authorize(actor, "panel.access");
  const settings = operation.settings.parse(input.settings);
  const by = await personOf(actor);
  const now = Date.now();
  const ref = { id: input.id, type: operation.type };
  const added = await addItemsToAction({
    action: { ...ref, title: input.title, author: by },
    items: input.items,
    settings,
    by,
    now,
  });
  if (added.status === "conflict") throw lockConflict(added.name);
  if (added.started.length === 0) return added.summary;

  // Not the time, as in a manual retry: one item can finish and start again by two calls within a millisecond, and
  // QStash would drop the second message as a duplicate.
  const tag = `add:${randomUUID()}`;
  await publish(
    [
      ...added.started.map((key) => itemMessage(ref, operation, key, tag)),
      watchdogMessage(ref, now),
    ],
    { swallow: true },
  );
  return added.summary;
}

/** item key → action id, for the items of a type that wait, run, retry or wait for a check. For feature pages. */
export async function getActiveItems(
  type: string,
): Promise<Record<string, string>> {
  return readLocks(type);
}

/** The action with this id, or null when there is none (or it ended over 7 days ago). */
export async function getAction(id: string): Promise<ActionSummary | null> {
  return readSummary(id);
}

/** The items of an action in their order. Empty when it is gone. */
export const getActionItems = (id: string): Promise<ActionItem[]> =>
  readItems(id);

/** The failed actions of a type with their settings, so a feature finds the one that its new action replaces. */
export async function getFailedActions(
  type: string,
): Promise<Array<ActionSummary & { settings: unknown }>> {
  const failed = (await readSummaries()).filter(
    (summary) => summary.type === type && summary.state === "failed",
  );
  return Promise.all(
    failed.map(async (summary) => ({
      ...summary,
      settings: await readSettings(summary.id),
    })),
  );
}

/**
 * Marks a failed action as resolved, because a new one does the rest of its work. Call it only after the new action
 * exists. Does nothing when the action is gone, runs again or is already settled. No access check: the calling
 * service authorizes.
 */
export async function resolveReplacedAction(
  actionId: string,
  by: Person,
): Promise<void> {
  await markActionResolved(actionId, by, Date.now());
}

/**
 * Closes one failed item or a warning, when the feature has a proof that its work is done or a newer attempt replaced
 * it. The other items stay as they are. `text` is the result shown. False: the item works again, was settled meanwhile or
 * is gone. `needs_check` is refused, only a person decides about it. No access check: the calling service authorizes.
 */
export async function settleItem(
  ref: ActionRef,
  item: Pick<ActionItem, "key" | "state">,
  { by, text }: { by: Person; text: string },
): Promise<boolean> {
  const { key, state } = item;
  if (
    state !== "data_error" &&
    state !== "transient_error" &&
    state !== "warning"
  )
    return false;
  const claimId = randomUUID();
  const now = Date.now();
  const claim = await claimDecision(ref, key, state, {
    now,
    deadline: now + CLAIM_MS,
    claimId,
    by,
  });
  if (claim.status !== "claimed") return false;
  const saved = await saveItemResult(
    ref,
    key,
    { state: "succeeded", result: { ...claim.item.result, text } },
    { states: [state], by, claimId },
    now,
  );
  return saved.status === "saved";
}

// ---------- For the background-actions module ----------

export function lockConflict(name: string): AppError {
  return new AppError(
    "CONFLICT",
    `„${name}” jest już w innej akcji w tle. Poczekaj na jej koniec albo sprawdź ją w zakładce „Akcje w tle”.`,
  );
}

/** Who acts, as saved in an action: the first name from `users`, else the start of the e-mail. */
export async function personOf(actor: Actor): Promise<Person> {
  if (actor.kind === "system") return SYSTEM_PERSON;
  const data = (
    await adminDB.collection("users").doc(actor.userId).get()
  ).data();
  const firstName =
    typeof data?.firstName === "string" ? data.firstName.trim() : "";
  const email = typeof data?.email === "string" ? data.email : "";
  return {
    id: actor.userId,
    name: firstName || email.split("@")[0] || "Pracownik",
  };
}

type Message = Parameters<Client["batchJSON"]>[0][number];

let client: Client | undefined;

/**
 * Not the shared client: its 5 attempts with growing pauses hold a click for seconds while QStash is down. A send of
 * the engine may fail, because the watchdog sends again what did not arrive.
 */
function qstash(): Client {
  client ??= new Client({
    token: getQstashEnv().QSTASH_TOKEN,
    retry: { retries: 3, backoff: () => 150 },
  });
  return client;
}

const jobUrl = () => `${getInternalBaseUrl()}/api/jobs/background-actions`;

/** QStash keeps deduplication ids for a while, so every intended delivery gets its own: `tag` says which one. */
const dedupId = (...parts: Array<string | number>) =>
  createHash("sha256").update(parts.join("\u0000")).digest("hex");

/**
 * The message of one attempt. `flowControl` limits the parallel items of one type; the order of messages is not kept.
 * QStash retries only deliver the message: the worker answers 200 for every outcome of the operation.
 */
export function itemMessage(
  ref: ActionRef,
  operation: Pick<BackgroundOperation, "parallelism">,
  key: string,
  tag: string,
  delayMs = 0,
): Message {
  const body: JobMessage = {
    kind: "item",
    actionId: ref.id,
    type: ref.type,
    key,
  };
  return {
    url: jobUrl(),
    body,
    retries: 3,
    flowControl: { key: ref.type, parallelism: operation.parallelism },
    deduplicationId: dedupId(ref.id, key, tag),
    ...(delayMs > 0 ? { delay: Math.ceil(delayMs / 1000) } : {}),
  };
}

/**
 * The next check of an action, at the next quarter of an hour (at least 5 minutes away). The time is the deduplication
 * id, so a second chain of checks of the same action (e.g. sent again from the read path) joins the first one.
 */
export function watchdogMessage(ref: ActionRef, now: number): Message {
  let due = (Math.floor(now / WATCHDOG_INTERVAL_MS) + 1) * WATCHDOG_INTERVAL_MS;
  if (due - now < 5 * 60_000) due += WATCHDOG_INTERVAL_MS;
  const body: JobMessage = {
    kind: "watchdog",
    actionId: ref.id,
    type: ref.type,
  };
  return {
    url: jobUrl(),
    body,
    retries: 3,
    notBefore: Math.floor(due / 1000),
    deduplicationId: dedupId(ref.id, "watchdog", due),
  };
}

const BATCH_SIZE = 100;

/** Sends messages. With `swallow` a failure is only logged: the watchdog sends again what did not arrive. */
export async function publish(
  messages: Message[],
  options: { swallow: boolean },
): Promise<void> {
  try {
    for (let start = 0; start < messages.length; start += BATCH_SIZE) {
      await qstash().batchJSON(messages.slice(start, start + BATCH_SIZE));
    }
  } catch (error) {
    if (!options.swallow) throw error;
    logError("backgroundActions.send", error);
  }
}

const kickedAt = new Map<string, number>();

/**
 * The safety net of the watchdog chain: a running action without progress for longer than one check gets its check
 * sent again. The deduplication id of the check makes this a no-op while the chain is alive. At most once a minute per
 * action and process, so polling does not call QStash every time.
 */
export async function ensureWatchdogs(
  summaries: ActionSummary[],
  now: number,
): Promise<void> {
  for (const [id, at] of kickedAt) if (now - at > STALL_MS) kickedAt.delete(id);
  const stalled = summaries.filter(
    (summary) =>
      summary.state === "running" &&
      summary.type !== SYSTEM_TYPE &&
      now - summary.progressAt > WATCHDOG_INTERVAL_MS + 5 * 60_000 &&
      now - (kickedAt.get(summary.id) ?? 0) > 60_000,
  );
  if (stalled.length === 0) return;
  for (const summary of stalled) kickedAt.set(summary.id, now);
  await publish(
    stalled.map((summary) => watchdogMessage(summary, now)),
    { swallow: true },
  );
}
