import { describe, expect, it, vi } from "vitest";
import { AI_TASK_LABELS } from "@/modules/ai/server/rulesCatalog";
import { knownTasks } from "@/modules/ai/server/tasks";
import type { AiRulesField } from "@/server/ai/types";

// The registry imports the server code of the features, whose imports start the Firebase SDK. It gets a project that
// does not exist and a key made here; the test calls nothing.
await vi.hoisted(async () => {
  const { generateKeyPairSync } = await import("node:crypto");
  const { privateKey } = generateKeyPairSync("rsa", {
    modulusLength: 2048,
    privateKeyEncoding: { type: "pkcs8", format: "pem" },
    publicKeyEncoding: { type: "spki", format: "pem" },
  });
  Object.assign(process.env, {
    NEXT_PUBLIC_FIREBASE_PROJECT_ID: "demo-unit",
    NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET: "demo-unit.appspot.com",
    FIREBASE_CLIENT_EMAIL: "unit@demo-unit.iam.gserviceaccount.com",
    FIREBASE_PRIVATE_KEY: privateKey,
  });
});

/** The fields of "Zasady AI" in F12 spec §4.2 (decisions of 2026-12-17 in §12). */
const SPEC_FIELDS = {
  parameters: ["questions"],
  titles: ["titles"],
  descriptions: [
    "allTexts",
    "sales",
    "advantages",
    "own",
    "rewrite",
    "specification",
    "questions",
  ],
  photos: ["thumbnail", "inUse"],
  replies: ["tone", "company"],
};

describe("rules of AI tasks", () => {
  it("every field of an area has one label, hint and default, and every task puts each of its fields in its system (K17)", () => {
    const tasks = knownTasks();
    const fields = new Map<string, AiRulesField>();
    const problems: string[] = [];
    for (const task of tasks) {
      if ((typeof task.system === "function") !== Boolean(task.rules))
        problems.push(`${task.id}: system is a function only with rules`);
      if (!task.rules) continue;
      if (!AI_TASK_LABELS[task.id]) problems.push(`${task.id}: no label`);
      const sentinels = Object.fromEntries(
        Object.keys(task.rules.fields).map((key) => [key, `@@${key}@@`]),
      );
      const system =
        typeof task.system === "function" ? task.system(sentinels) : "";
      for (const [key, field] of Object.entries(task.rules.fields)) {
        const id = `${task.rules.area}.${key}`;
        const known = fields.get(id);
        if (known && JSON.stringify(known) !== JSON.stringify(field))
          problems.push(`${task.id}: ${id} differs from another task`);
        fields.set(id, field);
        if (!system.includes(sentinels[key]))
          problems.push(`${task.id}: ${key} missing from system`);
      }
      if (system.includes("undefined"))
        problems.push(`${task.id}: system reads a field it does not declare`);
    }
    expect(problems).toEqual([]);

    const keysInCode = Object.fromEntries(
      Object.keys(SPEC_FIELDS).map((area) => [
        area,
        [...fields.keys()]
          .filter((id) => id.startsWith(`${area}.`))
          .map((id) => id.slice(area.length + 1))
          .sort(),
      ]),
    );
    expect(keysInCode).toEqual(
      Object.fromEntries(
        Object.entries(SPEC_FIELDS).map(([area, keys]) => [
          area,
          [...keys].sort(),
        ]),
      ),
    );
  });
});
