import "server-only";

import type { z } from "zod";
import type {
  AiImageTask,
  AiMessage,
  AiTask,
  AiTextTask,
  AiVersionView,
} from "./types";

/**
 * Describes one AI call of a feature (spec §7.1). The task lives in the module of the feature, which exports it from
 * its `server/service.ts` and lists it in `src/modules/ai/server/tasks.ts`.
 */
export function defineAiTask<Input, Schema extends z.ZodType>(
  task: AiTextTask<Input, Schema>,
): AiTextTask<Input, Schema>;
export function defineAiTask<Input>(
  task: AiImageTask<Input>,
): AiImageTask<Input>;
export function defineAiTask(task: AiTask): AiTask {
  return task;
}

/**
 * The whole message of a call: the message of the task and, for a correction, the previous version with the
 * instruction. The engine, the cost estimate and the prompt tests build it only here.
 */
export function buildTaskMessage<Input>(
  _task: AiTask<Input>,
  _input: Input,
  _correction?: {
    instruction: string;
    /** A previous image goes to the model as one more input image. */
    previous: Pick<AiVersionView, "output"> & { imagePath: string | null };
  },
): AiMessage & { system: string } {
  throw new Error("not implemented");
}
