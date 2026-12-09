import { Redis } from "@upstash/redis";

/** Klient Redis na bazę bieżącego workera (ten sam co kod aplikacji: env ustawia `env/int.ts`). */
export function testRedis(): Redis {
  const url = process.env.UPSTASH_REDIS_URL;
  const token = process.env.UPSTASH_REDIS_TOKEN;
  if (!url || !token) throw new Error("UPSTASH_REDIS_URL/TOKEN nieustawione (brak env/int.ts?)");
  return new Redis({ url, token });
}

/** Czyści bazę Redis workera (FLUSHDB dotyczy tylko bazy przypisanej do tokenu SRH). */
export async function flushRedis(): Promise<void> {
  await testRedis().flushdb();
}
