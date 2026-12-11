import { Redis } from "@upstash/redis";

/** Redis client for the current worker's database (same one the app uses; env comes from `env/int.ts`). */
export function testRedis(): Redis {
  const url = process.env.UPSTASH_REDIS_URL;
  const token = process.env.UPSTASH_REDIS_TOKEN;
  if (!url || !token)
    throw new Error("UPSTASH_REDIS_URL/TOKEN not set (is env/int.ts loaded?)");
  return new Redis({ url, token });
}

/** Clears the worker's Redis database (FLUSHDB only affects the database bound to the SRH token). */
export async function flushRedis(): Promise<void> {
  await testRedis().flushdb();
}
