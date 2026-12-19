/**
 * The setting and the last result of the automation in Firestore, and its Redis keys. The snapshot of a run is in
 * store.ts.
 *
 * - `bundles:run:<run id>:run`: what the run knew when it was prepared (`AutomationRun` with the models it left out).
 *   `lastRun` is counted from it and the snapshot anew after every part, so a message delivered twice counts once.
 * - `bundles:run:<run id>:previewed`: its preview was shown already.
 * - `bundles:automation:preview`: the checked run that waits for a person.
 * - `bundles:automation:lock`: `<run id>:queued` after "Uruchom teraz", `<owner>:running` while a job reads Allegro. The
 *   owner is new for every delivery: QStash may deliver a message again while the first delivery still hangs.
 *   Publishing holds no lock here, the locks of F9 show it.
 */
import "server-only";

import { z } from "zod";
import { getPolandDateString } from "@/lib/datetime";
import type { Actor } from "@/server/auth/permissions";
import { adminDB } from "@/server/firebase";
import { redis } from "@/server/redis";
import {
  type AutomationRun,
  AutomationRunSchema,
  type BundleAutomation,
  BundleAutomationSchema,
  MAX_RUN_AGE_MS,
} from "../schemas";

// ---------- Firestore ----------

const automationRef = () => adminDB.collection("bundleAutomation").doc("AL1");

/** Read strictly: a document that does not fit is an error and never looks like a switched off automation. */
export async function readAutomation(): Promise<BundleAutomation> {
  const snapshot = await automationRef().get();
  return BundleAutomationSchema.parse(snapshot.data() ?? {});
}

/** Does not touch `lastRun`. */
export async function saveAutomationEnabled(
  actor: Actor,
  enabled: boolean,
): Promise<void> {
  await automationRef().set(
    {
      enabled,
      updatedAt: new Date().toISOString(),
      updatedBy: actor.kind === "user" ? actor.userId : actor.name,
    },
    { merge: true },
  );
}

/** Does not touch the setting. False, and nothing is changed, when a run that started later is saved. */
export async function saveLastRun(run: AutomationRun): Promise<boolean> {
  const lastRun = AutomationRunSchema.parse(run);
  return adminDB.runTransaction(async (transaction) => {
    const ref = automationRef();
    const saved = z
      .object({
        lastRun: AutomationRunSchema.pick({
          runId: true,
          startedAt: true,
        }),
      })
      .safeParse((await transaction.get(ref)).data());
    const current = saved.success ? saved.data.lastRun : null;
    if (
      current &&
      current.runId !== lastRun.runId &&
      Date.parse(current.startedAt) > Date.parse(lastRun.startedAt)
    )
      return false;
    // `mergeFields` replaces the whole run: `merge` would keep the keys of the older one.
    transaction.set(ref, { lastRun }, { mergeFields: ["lastRun"] });
    return true;
  });
}

// ---------- What the run knew ----------

const RUN_TTL_SECONDS = 35 * 24 * 60 * 60;
const runKey = (runId: string) => `bundles:run:${runId}:run`;

/** Saved with the snapshot, and again at the start of publishing when more models were left out. */
export async function saveRunBase(run: AutomationRun): Promise<void> {
  await redis.set(
    runKey(run.runId),
    JSON.stringify(AutomationRunSchema.parse(run)),
    { ex: RUN_TTL_SECONDS },
  );
}

/** Null when there is none or it has expired. */
export async function readRunBase(
  runId: string,
): Promise<AutomationRun | null> {
  const stored = await redis.get<unknown>(runKey(runId));
  return stored === null ? null : AutomationRunSchema.parse(stored);
}

// ---------- The preview ----------

const PREVIEW_KEY = "bundles:automation:preview";
const PREVIEW_SECONDS = 24 * 60 * 60;

const StoredPreviewSchema = z.object({
  runId: z.uuid(),
  preparedAt: z.iso.datetime({ offset: true }),
  by: z.object({ id: z.string(), name: z.string() }),
  /** A bundle was published after the check. The change of the day is counted by the reader. */
  expired: z.boolean(),
});
export type StoredPreview = z.infer<typeof StoredPreviewSchema>;

// KEYS: preview, mark of the run. ARGV: preview, seconds, preparedAt, seconds of the mark.
const SAVE_PREVIEW_SCRIPT = `
if not redis.call("SET", KEYS[2], "1", "NX", "EX", ARGV[4]) then return 0 end
local raw = redis.call("GET", KEYS[1])
if raw and cjson.decode(raw).preparedAt > ARGV[3] then return 0 end
redis.call("SET", KEYS[1], ARGV[1], "EX", ARGV[2])
return 1
`;

/**
 * Shows the preview of a run once and in place of an older one: a message delivered again must not bring back what was
 * cancelled, has expired or was replaced.
 */
export async function savePreview(
  preview: Omit<StoredPreview, "expired">,
): Promise<void> {
  await redis.eval(
    SAVE_PREVIEW_SCRIPT,
    [PREVIEW_KEY, `bundles:run:${preview.runId}:previewed`],
    [
      JSON.stringify(StoredPreviewSchema.parse({ ...preview, expired: false })),
      PREVIEW_SECONDS,
      preview.preparedAt,
      RUN_TTL_SECONDS,
    ],
  );
}

export async function readPreview(): Promise<StoredPreview | null> {
  const stored = await redis.get<unknown>(PREVIEW_KEY);
  return stored === null ? null : StoredPreviewSchema.parse(stored);
}

/** Only the same day in Warsaw: the age of the models and the season are counted by it. */
export const isCurrentPreview = ({
  expired,
  preparedAt,
}: StoredPreview): boolean => {
  const prepared = new Date(preparedAt);
  return (
    !expired &&
    getPolandDateString(prepared) === getPolandDateString() &&
    Date.now() - prepared.getTime() < MAX_RUN_AGE_MS
  );
};

const EXPIRE_PREVIEW_SCRIPT = `
local raw = redis.call("GET", KEYS[1])
if not raw then return 0 end
local preview = cjson.decode(raw)
preview.expired = true
redis.call("SET", KEYS[1], cjson.encode(preview), "KEEPTTL")
return 1
`;

/** Call it whenever any publishing of bundles starts or changes something on Allegro. Without a preview does nothing. */
export async function expirePreview(): Promise<void> {
  await redis.eval(EXPIRE_PREVIEW_SCRIPT, [PREVIEW_KEY], []);
}

const TAKE_PREVIEW_SCRIPT = `
local raw = redis.call("GET", KEYS[1])
if not raw or cjson.decode(raw).runId ~= ARGV[1] then return 0 end
redis.call("DEL", KEYS[1])
return 1
`;

/**
 * Takes the decision about this run, before its publishing starts or by "Anuluj": only one caller gets true. False: it is
 * not there any more, somebody was faster or a newer run replaced it.
 */
export const removePreview = async (runId: string): Promise<boolean> =>
  (await redis.eval(TAKE_PREVIEW_SCRIPT, [PREVIEW_KEY], [runId])) === 1;

// ---------- The lock ----------

const LOCK_KEY = "bundles:automation:lock";
/** Longer than a request to Cloud Run can last, so a working check never loses it. A dead one frees it by itself. */
const LOCK_SECONDS = 6 * 60;

const CLAIM_SCRIPT = `
local current = redis.call("GET", KEYS[1])
if not current or current == ARGV[3] .. ":queued" then
  redis.call("SET", KEYS[1], ARGV[1] .. ":running", "EX", ARGV[2])
  return 1
end
return 0
`;

const RELEASE_SCRIPT = `
local current = redis.call("GET", KEYS[1])
if current == ARGV[1] .. ":queued" or current == ARGV[1] .. ":running" then
  return redis.call("DEL", KEYS[1])
end
return 0
`;

/** Takes the free lock for a run that will wait in QStash. False: another run works or waits. */
export async function queueLock(runId: string): Promise<boolean> {
  const taken = await redis.set(LOCK_KEY, `${runId}:queued`, {
    nx: true,
    ex: LOCK_SECONDS,
  });
  return taken === "OK";
}

/** `queuedRunId`: the run from the message, which "Uruchom teraz" queued. */
export const claimLock = async (
  owner: string,
  queuedRunId = "",
): Promise<boolean> =>
  (await redis.eval(
    CLAIM_SCRIPT,
    [LOCK_KEY],
    [owner, LOCK_SECONDS, queuedRunId],
  )) === 1;

/** Whether this delivery still holds the lock. Ask before the first write after a long read. */
export const holdsLock = async (owner: string): Promise<boolean> =>
  (await redis.get<string>(LOCK_KEY)) === `${owner}:running`;

/** `owner` of a running lock, or the run id of a queued one. */
export const releaseLock = async (owner: string): Promise<void> => {
  await redis.eval(RELEASE_SCRIPT, [LOCK_KEY], [owner]);
};

/** A run reads Allegro or waits in the queue. */
export const isChecking = async (): Promise<boolean> =>
  (await redis.exists(LOCK_KEY)) === 1;
