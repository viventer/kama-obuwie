import "server-only";

import type { CustomerServiceSummary, SyncView } from "../types";

/** Redis keys of the module (spec §5). */
export const SUMMARY_KEY = "customerService:summary";
export const LAST_SYNC_KEY = "customerService:lastSync";
export const openedKey = (threadId: string) =>
  `customerService:opened:${threadId}`;

/** Owner: S1. Counts again and saves `customerService:summary`: after every sync and every change of a thread. */
export async function refreshSummary(): Promise<void> {
  throw new Error("not implemented");
}

/** Owner: S1. Null before the first sync. */
export async function readSummary(): Promise<CustomerServiceSummary | null> {
  throw new Error("not implemented");
}

/** Owner: S1. `hasScope` false: Allegro refused the last reading, because the connection does not cover messages. */
export async function readSyncState(
  _now: Date,
): Promise<SyncView & { hasScope: boolean }> {
  throw new Error("not implemented");
}
