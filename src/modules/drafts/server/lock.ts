import "server-only";

import { type Actor, authorize } from "@/server/auth/permissions";
import { personOf } from "@/server/background-actions/service";
import type { Person } from "@/server/background-actions/types";
import { AppError } from "@/server/errors";
import { redis } from "@/server/redis";
import type { Lock } from "../action-schemas";
import type { LockState } from "../types";

/**
 * Redis `draft-lock:{id}`: `{userId}|{windowId}`, the users document id of the person who edits a draft or an import and
 * the window that used the lock last. The lock belongs to the person: every window of that person can save, and the
 * revision tells the windows apart. The window only decides who releases the lock, so closing a forgotten one does not
 * free a model that is edited in another. Every save extends the lock, and it ends 10 minutes after the last one.
 * Nobody can take it over (spec §2, "Blokada").
 */
const TTL_MS = 10 * 60_000;
const keyOf = (id: string) => `draft-lock:${id}`;

/** Returns the user who holds the lock after the call. Without a window the last one stays. */
const ACQUIRE = `
local user, window = string.match(redis.call("GET", KEYS[1]) or "", "^(.*)|(.*)$")
if user and user ~= ARGV[1] then return user end
if ARGV[2] ~= "" then window = ARGV[2] end
redis.call("SET", KEYS[1], ARGV[1] .. "|" .. (window or ""), "PX", ARGV[3])
return ARGV[1]
`;
const RELEASE = `
local holder = redis.call("GET", KEYS[1])
if holder == ARGV[1] .. "|" .. ARGV[2] or holder == ARGV[1] .. "|" then return redis.call("DEL", KEYS[1]) end
return 0
`;

/** The users document id, for the lock and for `updatedBy`. */
export function userIdOf(actor: Actor): string {
  if (actor.kind === "user") return actor.userId;
  throw new Error("A system actor does not edit drafts");
}

const personById = (userId: string): Promise<Person> =>
  personOf({ kind: "user", userId, role: "VERIFIED" });

/** Takes or extends the lock. "other" when somebody else has it: the card is then read only. */
export async function lockDraft(
  actor: Actor,
  { id, windowId }: Pick<Lock, "id"> & Partial<Lock>,
): Promise<NonNullable<LockState>> {
  authorize(actor, "panel.access");
  const userId = userIdOf(actor);
  // Upstash parses an answer that looks like JSON.
  const holder = String(
    await redis.eval(
      ACQUIRE,
      [keyOf(id)],
      [userId, windowId ?? "", String(TTL_MS)],
    ),
  );
  return holder === userId
    ? { kind: "own" }
    : { kind: "other", person: await personById(holder) };
}

/**
 * Leaving the card. Does nothing when somebody else or another window of this person used the lock last. A lock without
 * a window, taken by an operation after the former one ended (e.g. by AI titles), is released by any window of the person.
 */
export async function unlockDraft(
  actor: Actor,
  { id, windowId }: Lock,
): Promise<void> {
  authorize(actor, "panel.access");
  await redis.eval(RELEASE, [keyOf(id)], [userIdOf(actor), windowId]);
}

/**
 * For every service that changes a draft or an import: extends the lock or refuses (K9). Pass `windowId` when the input
 * has one.
 */
export async function requireLock(
  actor: Actor,
  id: string,
  windowId?: string,
): Promise<void> {
  const lock = await lockDraft(actor, { id, windowId });
  if (lock.kind === "other")
    throw new AppError(
      "CONFLICT",
      `${lock.person.name} edytuje to teraz. Zmiany będą możliwe, gdy skończy albo po 10 minutach bez zmian.`,
    );
}

/** In the order of `ids`. Takes nothing. */
export async function readLocks(
  actor: Actor,
  ids: string[],
): Promise<LockState[]> {
  authorize(actor, "panel.access");
  if (ids.length === 0) return [];
  const holders = await redis.mget<unknown[]>(...ids.map(keyOf));
  return Promise.all(
    holders.map(async (holder): Promise<LockState> => {
      if (holder === null) return null;
      const userId = String(holder).replace(/\|[^|]*$/, "");
      return actor.kind === "user" && userId === actor.userId
        ? { kind: "own" }
        : { kind: "other", person: await personById(userId) };
    }),
  );
}
