import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, describe, expect, it, vi } from "vitest";
import { TEST_TASK_INPUT, testTask } from "@/modules/ai/tasks/test-task";
import { expectPromptSnapshot } from "../../../support/aiPrompts";

afterEach(() => {
  vi.unstubAllEnvs();
});

describe("the test task of AI", () => {
  it("sends the saved prompt of its version (K15)", () => {
    expectPromptSnapshot(testTask, TEST_TASK_INPUT);
  });

  it("accepts a good answer and rejects a wrong shape and a price", () => {
    const verdict = (answer: unknown) => {
      const parsed = testTask.output(TEST_TASK_INPUT).safeParse(answer);
      if (!parsed.success) return "schema";
      return testTask.check?.(parsed.data, TEST_TASK_INPUT) ? "check" : "ok";
    };
    expect([
      verdict({ text: "Złote sandały na słupku 7 cm" }),
      verdict({ title: "Złote sandały" }),
      verdict({ text: "  " }),
      verdict({ text: "Złote sandały 199 zł" }),
    ]).toEqual(["ok", "schema", "schema", "check"]);
  });
});

describe("prompt guard", () => {
  it("stops a changed prompt until its version is raised and saved (K15)", () => {
    const folder = mkdtempSync(join(tmpdir(), "prompts-"));
    const run = (task: typeof testTask, update = false) => {
      vi.stubEnv("UPDATE_PROMPTS", update ? "1" : "");
      try {
        expectPromptSnapshot(task, TEST_TASK_INPUT, folder);
        return "ok";
      } catch (error) {
        return String(error).includes("without a new version")
          ? "raise the version"
          : "save the prompt";
      }
    };
    if (typeof testTask.system !== "string")
      throw new Error("The test task has a constant system");
    const changed = { ...testTask, system: `${testTask.system} Krócej.` };
    const raised = { ...changed, version: 2 };
    try {
      expect([
        run(testTask),
        run(testTask, true),
        run(testTask),
        run(changed),
        run(changed, true),
        run(raised),
        run(raised, true),
        run(raised),
        run(testTask),
      ]).toEqual([
        "save the prompt",
        "ok",
        "ok",
        "raise the version",
        "raise the version",
        "save the prompt",
        "ok",
        "ok",
        "raise the version",
      ]);
    } finally {
      rmSync(folder, { recursive: true });
    }
  });
});
