import "server-only";

import { z } from "zod";
import { logError } from "@/server/errors";
import { redis } from "@/server/redis";
import { ThreadSourceSchema } from "../schemas";
import type { CustomerServiceSummary, SyncView } from "../types";
import { isStale } from "./dates";
import { topicOf } from "./labels";
import { countTabs, previewOf } from "./queue";
import { isUrgentClaim } from "./state";
import { readOpenThreads } from "./threads";

/** Redis keys of the module (spec §5). */
export const SUMMARY_KEY = "customerService:summary";
export const LAST_SYNC_KEY = "customerService:lastSync";
export const openedKey = (threadId: string) =>
  `customerService:opened:${threadId}`;

/** Counts again and saves `customerService:summary`: after every sync and every change of a thread. */
export async function refreshSummary(): Promise<void> {
  const threads = await readOpenThreads();
  const now = new Date();
  const tabs = countTabs(threads, now);
  const summary: CustomerServiceSummary = {
    total: tabs.MESSAGES.count + tabs.DISPUTES.count + tabs.CLAIMS.count,
    urgentClaims: threads.filter((thread) => isUrgentClaim(thread, now)).length,
    tabs,
    preview: previewOf(threads, now).map(({ thread, why }) => ({
      threadId: thread.id,
      tab: thread.tab,
      topic: topicOf(thread),
      buyerLogin: thread.buyerLogin,
      why,
    })),
    updatedAt: now.toISOString(),
  };
  await redis.set(SUMMARY_KEY, summary);
}

/** After a change of a person: the change is saved, so a counter that is late until the next sync is no failure. */
export async function refreshSummaryAfterChange(): Promise<void> {
  try {
    await refreshSummary();
  } catch (error) {
    logError("customerService.refreshSummary", error);
  }
}

/** Null before the first sync. */
export async function readSummary(): Promise<CustomerServiceSummary | null> {
  return redis.get<CustomerServiceSummary>(SUMMARY_KEY);
}

/** `customerService:lastSync` */
const LastSyncSchema = z.object({
  /** When the last successful run began. Null: none yet. */
  at: z.string().nullable(),
  hasScope: z.boolean(),
  /** Threads that could not be read then: the next run reads them again. */
  retry: z.array(
    z.object({ source: ThreadSourceSchema, allegroId: z.string() }),
  ),
});
export type LastSync = z.infer<typeof LastSyncSchema>;

const NEVER: LastSync = { at: null, hasScope: true, retry: [] };

const parseLastSync = (value: unknown): LastSync =>
  LastSyncSchema.safeParse(value).data ?? NEVER;

export const readLastSync = async (): Promise<LastSync> =>
  parseLastSync(await redis.get(LAST_SYNC_KEY));

export async function saveLastSync(lastSync: LastSync): Promise<void> {
  await redis.set(LAST_SYNC_KEY, lastSync);
}

const toSyncState = (
  { at, hasScope }: LastSync,
  now: Date,
): SyncView & { hasScope: boolean } => ({
  lastSuccessAt: at,
  isStale: isStale(at, now),
  hasScope,
});

/** `hasScope` false: Allegro refused the last reading, because the connection does not cover messages. */
export async function readSyncState(
  now: Date,
): Promise<SyncView & { hasScope: boolean }> {
  return toSyncState(await readLastSync(), now);
}

/** Both at once: the tile of the indicator is on every page, so it costs one command. */
export async function readIndicator(now: Date): Promise<{
  summary: CustomerServiceSummary | null;
  sync: SyncView;
}> {
  const [summary, lastSync] = await redis.mget<
    [CustomerServiceSummary | null, unknown]
  >(SUMMARY_KEY, LAST_SYNC_KEY);
  const { lastSuccessAt, isStale: stale } = toSyncState(
    parseLastSync(lastSync),
    now,
  );
  return { summary, sync: { lastSuccessAt, isStale: stale } };
}
