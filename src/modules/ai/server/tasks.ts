import "server-only";

import { publicEnv } from "@/lib/public-env";
import {
  claimTask,
  replyTask,
} from "@/modules/customer-service/server/service";
import {
  advantagesTask,
  inUseTask,
  ownTask,
  parametersTask,
  questionsTask,
  rewriteTask,
  salesTask,
  sameShotTask,
  scenesTask,
  specificationTask,
  thumbnailTask,
  titlesTask,
} from "@/modules/drafts/server/service";
import type { AiTask } from "@/server/ai/types";
import { testTask } from "../tasks/test-task";

/** Features export their tasks from their `server/service.ts`; they are listed here. */
const tasks = [
  parametersTask,
  titlesTask,
  salesTask,
  advantagesTask,
  ownTask,
  rewriteTask,
  specificationTask,
  questionsTask,
  thumbnailTask,
  inUseTask,
  sameShotTask,
  scenesTask,
  replyTask,
  claimTask,
] as AiTask[];

/** The registry: the worker finds the task of a job here. The test task exists only outside production. */
export function findTask(taskId: string): AiTask | undefined {
  return knownTasks().find((task) => task.id === taskId);
}

/** Every task of the registry, in its order. "Zasady AI" reads the areas and fields of their rules from it. */
export function knownTasks(): AiTask[] {
  return publicEnv.nodeEnv === "production" ? tasks : [...tasks, testTask];
}
