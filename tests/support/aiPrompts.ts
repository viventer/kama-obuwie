import { createHash } from "node:crypto";
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { z } from "zod";
import { buildTaskMessage } from "@/server/ai/task";
import type { AiTask } from "@/server/ai/types";

const FOLDER = "tests/fixtures/ai";
type Lock = Record<string, { version: number; sha256: string }>;

/**
 * Guards the prompt of a task (F0 spec §7.2): the message built from a constant input has to be the same as the saved
 * one in `<task id>.v<version>.txt`, and `prompts.lock.json` keeps the version with the hash of that text.
 *
 * After a change of a prompt raise `version` in the task and run the test once with `UPDATE_PROMPTS=1`. It saves the
 * new text and refuses one that has changed under the same version.
 */
export function expectPromptSnapshot<Input>(
  task: AiTask<Input>,
  input: Input,
  folder = FOLDER,
): void {
  const lockPath = join(folder, "prompts.lock.json");
  const textPath = join(folder, `${task.id}.v${task.version}.txt`);
  const lock = (
    existsSync(lockPath) ? JSON.parse(readFileSync(lockPath, "utf8")) : {}
  ) as Lock;
  const locked = lock[task.id];
  const text = promptText(task, input);
  const sha256 = createHash("sha256").update(text).digest("hex");

  if (
    locked &&
    (task.version < locked.version ||
      (task.version === locked.version && sha256 !== locked.sha256))
  )
    throw new Error(
      `The prompt of ${task.id} changed without a new version: raise \`version\` above ${locked.version}, then run the test with UPDATE_PROMPTS=1.`,
    );
  if (process.env.UPDATE_PROMPTS === "1") {
    writeFileSync(textPath, text);
    const next = { ...lock, [task.id]: { version: task.version, sha256 } };
    writeFileSync(lockPath, `${JSON.stringify(next, null, 2)}\n`);
    return;
  }
  if (
    locked?.version !== task.version ||
    !existsSync(textPath) ||
    readFileSync(textPath, "utf8") !== text
  )
    throw new Error(
      `The saved prompt of ${task.id} v${task.version} is missing or different: run the test with UPDATE_PROMPTS=1 and commit ${folder}.`,
    );
}

/** Everything of the task that the model reads, also the descriptions in the schema of the answer. */
function promptText<Input>(task: AiTask<Input>, input: Input): string {
  const message = buildTaskMessage(task, input);
  const parts = [
    ["system", message.system],
    ["prompt", message.prompt],
    ["images", (message.images ?? []).join("\n")],
    [
      "schema",
      task.kind === "text"
        ? JSON.stringify(
            z.toJSONSchema(task.output(input), {
              target: "draft-7",
              io: "input",
            }),
            null,
            2,
          )
        : "",
    ],
  ];
  return `${parts
    .filter(([, text]) => text)
    .map(([name, text]) => `[${name}]\n${text}`)
    .join("\n\n")}\n`;
}
