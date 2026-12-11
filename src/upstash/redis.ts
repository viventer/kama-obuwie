import { AsyncLocalStorage } from "node:async_hooks";
import { Redis } from "@upstash/redis";
import { getRedisEnv } from "@/server/env";

const redisCommandCounts = new AsyncLocalStorage<Map<string, number>>();

const COMMAND_LOG_ENABLED = true;

const SKIP_PROXY_KEYS = new Set([
  "then",
  "catch",
  "finally",
  "constructor",
  "toJSON",
]);

let redisClient: Redis | undefined;

// Created on first use, so a build does not need the Redis secrets.
function getRedisClient(): Redis {
  if (!redisClient) {
    const { UPSTASH_REDIS_URL, UPSTASH_REDIS_TOKEN } = getRedisEnv();
    redisClient = new Redis({
      url: UPSTASH_REDIS_URL,
      token: UPSTASH_REDIS_TOKEN,
    });
  }
  return redisClient;
}

export const redis: Redis = new Proxy({} as Redis, {
  get(_target, prop) {
    const client = getRedisClient();
    const value = Reflect.get(client, prop, client);
    if (
      !COMMAND_LOG_ENABLED ||
      typeof prop !== "string" ||
      typeof value !== "function" ||
      SKIP_PROXY_KEYS.has(prop) ||
      prop.startsWith("_")
    ) {
      return value;
    }

    return (...args: unknown[]) => {
      const counts = redisCommandCounts.getStore();
      if (counts) {
        counts.set(prop, (counts.get(prop) ?? 0) + 1);
      }
      return value.apply(client, args);
    };
  },
});

export async function withRedisCommandLog<T>(
  label: string,
  fn: () => Promise<T>,
): Promise<T> {
  if (!COMMAND_LOG_ENABLED) {
    return fn();
  }

  return redisCommandCounts.run(new Map(), async () => {
    const startedAt = Date.now();
    try {
      return await fn();
    } finally {
      const counts = redisCommandCounts.getStore() ?? new Map();
      const total = [...counts.values()].reduce((sum, n) => sum + n, 0);
      console.log(
        `[redis-commands] ${label} total=${total} elapsedMs=${Date.now() - startedAt} counts=${JSON.stringify(Object.fromEntries(counts))}`,
      );
    }
  });
}
