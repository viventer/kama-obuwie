import "server-only";

import type { BackgroundOperation, JobMessage } from "./types";

/**
 * The delayed check of an action, every 15 minutes until it ends: sends again what got stuck and ends an action
 * without progress for an hour.
 */
export async function runWatchdog(
  _operation: BackgroundOperation,
  _message: Extract<JobMessage, { kind: "watchdog" }>,
): Promise<void> {
  throw new Error("not implemented");
}
