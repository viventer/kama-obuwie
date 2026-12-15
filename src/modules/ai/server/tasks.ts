import "server-only";

import type { AiTask } from "@/server/ai/types";

/**
 * The registry: the worker finds the task of a job here. Features export their tasks from their `server/service.ts`;
 * they are listed in this file. The test task is listed only outside production.
 */
export function findTask(_taskId: string): AiTask | undefined {
  throw new Error("not implemented");
}
