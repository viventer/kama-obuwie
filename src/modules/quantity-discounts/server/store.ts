import "server-only";

import { FieldValue } from "firebase-admin/firestore";
import type { z } from "zod";
import type { Actor } from "@/server/auth/permissions";
import { adminDB } from "@/server/firebase";
import { redis } from "@/server/redis";
import {
  type LastRun,
  LastRunSchema,
  PendingSchema,
  type QuantityDiscountCategory,
  QuantityDiscountCategorySchema,
  type QuantityDiscountSettings,
  QuantityDiscountSettingsSchema,
} from "../schemas";

// ---------- Firestore ----------
//
// Read strictly: a document that does not fit its schema stops the caller, because a wrong percentage or a lost
// promotion id would change discounts of the whole shop.

const settingsRef = () =>
  adminDB.collection("quantityDiscountSettings").doc("main");
const categoriesRef = () => adminDB.collection("quantityDiscounts");

const now = () => new Date().toISOString();

/** Without the document: switched off, 15%, nothing excluded. */
export async function readSettings(): Promise<QuantityDiscountSettings> {
  const snapshot = await settingsRef().get();
  return QuantityDiscountSettingsSchema.parse(snapshot.data() ?? {});
}

const editedBy = (actor: Actor) => ({
  updatedAt: now(),
  updatedBy: actor.kind === "user" ? actor.userId : actor.name,
});

/** Changes only the given fields. */
export async function saveSettings(
  actor: Actor,
  change: Partial<Pick<QuantityDiscountSettings, "enabled" | "percentage">>,
): Promise<void> {
  await settingsRef().set({ ...change, ...editedBy(actor) }, { merge: true });
}

/** Changes only the entry of this category, so two switches clicked one after another both stay. */
export async function saveCategoryExcluded(
  actor: Actor,
  categoryId: string,
  excluded: boolean,
): Promise<void> {
  await settingsRef().set(
    {
      excludedCategoryIds: excluded
        ? FieldValue.arrayUnion(categoryId)
        : FieldValue.arrayRemove(categoryId),
      ...editedBy(actor),
    },
    { merge: true },
  );
}

export async function saveLastRun(lastRun: LastRun): Promise<void> {
  await settingsRef().set(
    { lastRun: LastRunSchema.parse(lastRun) },
    { merge: true },
  );
}

export async function readCategories(): Promise<QuantityDiscountCategory[]> {
  const snapshot = await categoriesRef().get();
  return snapshot.docs.map((doc) =>
    QuantityDiscountCategorySchema.parse({ ...doc.data(), categoryId: doc.id }),
  );
}

/**
 * Step 1 of a rebuild, before the first DELETE. `promotionIds` are the discounts the category has now: one recognised
 * by an older intent would not fit the new one. Throws for a list that Allegro would refuse as too long.
 */
export async function saveIntent(
  categoryId: string,
  promotionIds: string[],
  intent: Omit<z.input<typeof PendingSchema>, "at">,
): Promise<void> {
  await categoriesRef()
    .doc(categoryId)
    .set(
      {
        promotionIds,
        pending: PendingSchema.parse({ ...intent, at: now() }),
      },
      { merge: true },
    );
}

/** The managed discounts of the category. Removes the intent: what it announced is known now. */
export async function saveDiscounts(
  categoryId: string,
  discounts: Pick<
    QuantityDiscountCategory,
    "promotionIds" | "takenOver" | "acceptedOfferIds" | "skipped"
  >,
): Promise<void> {
  const {
    categoryId: _,
    pending: __,
    ...data
  } = QuantityDiscountCategorySchema.parse({
    ...discounts,
    categoryId,
    updatedAt: now(),
  });
  await categoriesRef().doc(categoryId).set(data);
}

/** After the discounts of the category were removed from Allegro. */
export async function deleteCategory(categoryId: string): Promise<void> {
  await categoriesRef().doc(categoryId).delete();
}

// ---------- Redis ----------
//
// `quantity-discounts:lock`: `<runId>:queued` after "Uruchom teraz" (the job waits in QStash), `<owner>:running` after
//   a job took it. The owner is new for every delivery: QStash may deliver a message again while the first delivery
//   still hangs, and with the id from the message both would hold the lock. Two runs at once would create two discounts
//   for a category, and Allegro does not prevent it. The run extends the lock before every change; after a crash it
//   expires in 2 minutes.
const LOCK_KEY = "quantity-discounts:lock";
const LOCK_SECONDS = 2 * 60;

/** Takes the lock: free, or queued for the run of this message. */
const CLAIM_SCRIPT = `
local current = redis.call("GET", KEYS[1])
if not current or current == ARGV[3] .. ":queued" then
  redis.call("SET", KEYS[1], ARGV[1] .. ":running", "EX", ARGV[2])
  return 1
end
return 0
`;

/** Extends the lock only when this run still holds it. */
const EXTEND_SCRIPT = `
if redis.call("GET", KEYS[1]) == ARGV[1] .. ":running" then
  return redis.call("EXPIRE", KEYS[1], ARGV[2])
end
return 0
`;

/** Removes the lock only when it belongs to this run. */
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

/** False: the lock is lost and the run has to stop before its next change at Allegro. */
export const extendLock = async (owner: string): Promise<boolean> =>
  (await redis.eval(EXTEND_SCRIPT, [LOCK_KEY], [owner, LOCK_SECONDS])) === 1;

/** `owner` of a running lock, or the run id of a queued one. */
export const releaseLock = async (owner: string): Promise<void> => {
  await redis.eval(RELEASE_SCRIPT, [LOCK_KEY], [owner]);
};

/** A run works or waits in the queue. */
export const isRunning = async (): Promise<boolean> =>
  (await redis.exists(LOCK_KEY)) === 1;
