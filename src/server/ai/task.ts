import "server-only";

import type { z } from "zod";
import { AI_RULES_FIELD_MAX } from "./schemas";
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
 * The whole message of a call: the instructions with the rules, the message of the task and, for a correction, the
 * previous version with the instruction. The engine, the cost estimate, the prompt tests and `ai-try` build it only
 * here. `rules` are the values of the fields by key (`loadRules`); a field they miss, or all of them when there are
 * none, takes its default from code. A task without rules ignores them.
 */
export function buildTaskMessage<Input>(
  task: AiTask<Input>,
  input: Input,
  correction?: AiCorrection,
  rules?: Record<string, string>,
): AiMessage & { system: string } {
  const system =
    typeof task.system === "string"
      ? task.system
      : task.system(
          Object.fromEntries(
            Object.entries(task.rules?.fields ?? {}).map(([key, field]) => [
              key,
              rules?.[key] ?? field.default,
            ]),
          ),
        );
  const message = task.build(input);
  if (!correction) return { system, ...message };

  const { instruction, previous } = correction;
  const images = [...(message.images ?? [])];
  if (previous.imagePath) images.push(previous.imagePath);
  return {
    system,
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

/**
 * Every field of the task at the longest content the panel accepts. The cost estimate builds the message with them, so
 * a reservation is never below the real cost, whatever the panel holds, and the request reads no rules from Firestore.
 */
export function rulesAtLimit<Input>(
  task: AiTask<Input>,
): Record<string, string> {
  return Object.fromEntries(
    Object.keys(task.rules?.fields ?? {}).map((key) => [
      key,
      "x".repeat(AI_RULES_FIELD_MAX),
    ]),
  );
}
