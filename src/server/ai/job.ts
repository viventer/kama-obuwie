import "server-only";

import type { AiTask } from "./types";

/**
 * Carries out one job: takes it from Redis, calls the model, settles the cost, writes the log, saves the version or the
 * error, calls `onResult` (order: implementation.md §5, S1 rule 2).
 *
 * Throws only before the job is taken, so QStash delivers the message again. `findTask` is the registry of the module:
 * the engine knows no feature.
 */
export async function executeJob(
  _jobId: string,
  _findTask: (taskId: string) => AiTask | undefined,
): Promise<void> {
  throw new Error("not implemented");
}
