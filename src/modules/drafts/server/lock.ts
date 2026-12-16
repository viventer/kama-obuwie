import "server-only";

import { type Actor, authorize } from "@/server/auth/permissions";
import { personOf } from "@/server/background-actions/service";
import type { Person } from "@/server/background-actions/types";
import { AppError } from "@/server/errors";
import { redis } from "@/server/redis";
import type { LockState } from "../types";

/**
 * Redis `draft-lock:{id}`: the users document id of the person who edits a draft or an import. It belongs to the
 * person, not to the window; the revision tells two windows apart. Every save extends it, and it ends 10 minutes after
 * the last one. Nobody can take it over (spec §2, "Blokada").
 */
const TTL_MS = 10 * 60_000;
const keyOf = (id: string) => `draft-lock:${id}`;

/** Returns who holds the lock after the call. */
const ACQUIRE = `
local holder = redis.call("GET", KEYS[1])
if holder and holder ~= ARGV[1] then return holder end
redis.call("SET", KEYS[1], ARGV[1], "PX", ARGV[2])
return ARGV[1]
`;
const RELEASE = `
if redis.call("GET", KEYS[1]) == ARGV[1] then return redis.call("DEL", KEYS[1]) end
return 0
`;

function userIdOf(actor: Actor): string {
  if (actor.kind === "user") return actor.userId;
  throw new Error("A system actor does not edit drafts");
}

const personById = (userId: string): Promise<Person> =>
  personOf({ kind: "user", userId, role: "VERIFIED" });

/** Takes or extends the lock. "other" when somebody else has it: the card is then read only. */
export async function lockDraft(
  actor: Actor,
  { id }: { id: string },
): Promise<NonNullable<LockState>> {
  authorize(actor, "panel.access");
  const userId = userIdOf(actor);
  // Upstash parses an answer that looks like JSON.
  const holder = String(
    await redis.eval(ACQUIRE, [keyOf(id)], [userId, String(TTL_MS)]),
  );
  return holder === userId
    ? { kind: "own" }
    : { kind: "other", person: await personById(holder) };
}

/** Leaving the card. Does nothing when the lock belongs to somebody else. */
export async function unlockDraft(
  actor: Actor,
  { id }: { id: string },
): Promise<void> {
  authorize(actor, "panel.access");
  await redis.eval(RELEASE, [keyOf(id)], [userIdOf(actor)]);
}

/** For every service that changes a draft or an import: extends the lock or refuses (K9). */
export async function requireLock(actor: Actor, id: string): Promise<void> {
  const lock = await lockDraft(actor, { id });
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
      const userId = String(holder);
      return actor.kind === "user" && userId === actor.userId
        ? { kind: "own" }
        : { kind: "other", person: await personById(userId) };
    }),
  );
}
