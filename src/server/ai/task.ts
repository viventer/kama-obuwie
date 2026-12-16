import "server-only";

import type { z } from "zod";
import type {
  AiCorrection,
  AiImageTask,
  AiMessage,
  AiTask,
  AiTextTask,
} from "./types";
import { untrusted } from "./untrusted";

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
  task: AiTask<Input>,
  input: Input,
  correction?: AiCorrection,
): AiMessage & { system: string } {
  const message = task.build(input);
  if (!correction) return { system: task.system, ...message };

  const { instruction, previous } = correction;
  const images = [...(message.images ?? [])];
  if (previous.imagePath) images.push(previous.imagePath);
  return {
    system: task.system,
    prompt: [
      message.prompt,
      previous.imagePath
        ? "Ostatni załączony obraz to poprzednia wersja wyniku."
        : untrusted(
            "Poprzednia wersja wyniku",
            JSON.stringify(previous.output),
          ),
      `Popraw poprzednią wersję według polecenia użytkownika: ${instruction}`,
    ].join("\n\n"),
    ...(images.length > 0 ? { images } : {}),
  };
}
