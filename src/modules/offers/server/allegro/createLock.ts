import "server-only";

import { redis } from "@/server/redis";

/**
 * The lock of the creation of one Allegro offer, `offer-create:{offerId}:{size}`. It holds the name of its owner, so
 * the same background item can come back to it and nobody removes the lock of someone else. It lives longer than one
 * attempt (4 minutes), so it ends only after the last request of its owner.
 */
const TTL_MS = 5 * 60_000;
const keyOf = (offerId: string, size: string) =>
  `offer-create:${offerId}:${size}`;

const ACQUIRE = `
if redis.call("SET", KEYS[1], ARGV[1], "NX", "PX", ARGV[2]) then return "new" end
if redis.call("GET", KEYS[1]) ~= ARGV[1] then return "busy" end
redis.call("PEXPIRE", KEYS[1], ARGV[2])
return "own"
`;
const RELEASE = `
if redis.call("GET", KEYS[1]) == ARGV[1] then return redis.call("DEL", KEYS[1]) end
return 0
`;

/** "own": the owner holds it from an earlier attempt whose outcome is unknown. */
export function acquireCreateLock(
  offerId: string,
  size: string,
  owner: string,
): Promise<"new" | "own" | "busy"> {
  return redis.eval(
    ACQUIRE,
    [keyOf(offerId, size)],
    [owner, String(TTL_MS)],
  ) as Promise<"new" | "own" | "busy">;
}

export async function releaseCreateLock(
  offerId: string,
  size: string,
  owner: string,
): Promise<void> {
  await redis.eval(RELEASE, [keyOf(offerId, size)], [owner]);
}
