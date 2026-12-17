import "server-only";

import { publicEnv } from "@/lib/public-env";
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
] as AiTask[];

/** The registry: the worker finds the task of a job here. The test task exists only outside production. */
export function findTask(taskId: string): AiTask | undefined {
  const known =
    publicEnv.nodeEnv === "production" ? tasks : [...tasks, testTask];
  return known.find((task) => task.id === taskId);
}
