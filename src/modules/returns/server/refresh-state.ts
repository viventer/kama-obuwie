import "server-only";

import { redis } from "@/server/redis";

const KEY = "returns:refreshed-at";

/** "Statusy paczek: dziś 14:00". Null before the first refresh. */
export const readRefreshedAt = (): Promise<string | null> =>
  redis.get<string>(KEY);

export async function saveRefreshedAt(): Promise<void> {
  await redis.set(KEY, new Date().toISOString());
}
