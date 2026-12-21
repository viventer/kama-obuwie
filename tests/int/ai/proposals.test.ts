import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { z } from "zod";
import { publicEnv } from "@/lib/public-env";
import { getDemoField, getProposals } from "@/modules/ai/server/queries";
import { acceptDemo, generateDemo } from "@/modules/ai/server/service";
import { findTask } from "@/modules/ai/server/tasks";
import { findSimilarProducts } from "@/modules/offers/server/queries";
import { AI_MODELS } from "@/server/ai/models";
import {
  askedProposals,
  dismissError,
  getProposalVersion,
  markProposalAccepted,
  requestProposal,
} from "@/server/ai/service";
import { defineAiTask } from "@/server/ai/task";
import type { AiTaskResult } from "@/server/ai/types";
import type { Actor } from "@/server/auth/permissions";
import { AppError } from "@/server/errors";
import { adminStorage } from "@/server/firebase";
import {
  deliver,
  idOf,
  jobOf,
  money,
  panelUser,
  pastUsage,
  runTask,
  setTime,
  startQstash,
  stored,
  usageLog,
  viewOf,
  watchLogs,
} from "../../drivers/ai";
import { fake } from "../../drivers/fakeServices";
import { isolateTests } from "../../support/intTests";

const SECRET = "rozmowa z klientem";
const MINUTE = 60_000;
const results: AiTaskResult[] = [];

const base = {
  feature: "DEMO",
  version: 1,
  model: "demo",
  timeoutMs: 60_000,
  system: "System",
} as const;

/** A task like F10: personal data, its own check and `onResult`. */
const reply = defineAiTask({
  ...base,
  id: "DEMO.reply",
  kind: "text",
  zeroDataRetention: true,
  maxOutputTokens: 100,
  build: (input: { text: string }) => ({ prompt: input.text }),
  output: () => z.object({ text: z.string().max(40) }),
  check({ text }) {
    if (text === "throw") throw new Error(`check failed on ${SECRET}`);
    return text.startsWith("bad") ? `odrzucone: ${text}` : null;
  },
  async onResult(_subjectKey, result) {
    results.push(result);
    throw new Error(`onResult failed on ${SECRET}`);
  },
});

let anna: Actor;
let kasia: Actor;
let logs: () => string;

isolateTests();
beforeEach(async () => {
  startQstash();
  results.length = 0;
  logs = watchLogs();
  anna = await panelUser("Anna");
  kasia = await panelUser("Kasia");
});
afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
});

const KEY = "thread_1_reply";
const askReply = (actor: Actor = anna, task = reply) =>
  requestProposal(actor, task, KEY, { text: SECRET });

const errorOf = (call: Promise<unknown>) =>
  call.then(
    () => null,
    (error: unknown) => (error instanceof AppError ? error.code : error),
  );

describe("AI proposals", () => {
  it("one click gives one version although the browser is closed, and a repeated click or message gives nothing more (K7, K8)", async () => {
    const [first, second] = await Promise.all([
      askReply(anna),
      askReply(kasia),
    ]);
    const jobId = jobOf(first);
    expect(jobOf(second)).toBe(jobId);
    expect(jobOf(await askReply())).toBe(jobId);
    expect(fake.qstashMessages).toEqual([{ jobId }]);
    expect(await viewOf(anna, KEY)).toMatchObject({
      state: "GENERATING",
      versions: [],
    });
    expect((await money(anna)).reservations).toBe(1);

    await Promise.all([runTask(jobId, reply), runTask(jobId, reply)]);
    await runTask(jobId, reply);
    expect(fake.aiRequests).toHaveLength(1);
    expect(await viewOf(anna, KEY)).toMatchObject({
      state: "PROPOSAL",
      current: 1,
      versions: [{ n: 1, output: { text: "Propozycja AI" } }],
    });
    expect(results).toEqual([
      { status: "OK", n: 1, output: { text: "Propozycja AI" } },
    ]);
  });

  it("a field that already generates returns its job also when the limit is used up (K7)", async () => {
    // Room for one call: the 200th of the day.
    await pastUsage(anna, 0.1, 199);
    const jobId = jobOf(await askReply());
    expect(await askReply()).toEqual({ status: "GENERATING", jobId });
    expect(
      await requestProposal(anna, reply, "other", { text: "" }),
    ).toMatchObject({ status: "LIMIT", scope: "USER" });
  });

  it("the worker accepts a signed message of the registered task and saves the person's acceptance apart from the proposal (K8, K12)", async () => {
    fake.aiOutput = { text: "Złote sandały" };
    expect(await deliver(jobOf(await generateDemo(anna, {})))).toBe(200);
    const { subjectKey } = await getDemoField(anna);
    // The result waits in `aiProposals` and touches nothing else.
    expect(await getDemoField(anna)).toMatchObject({ text: "" });

    await acceptDemo(anna, { n: 1, text: "Złote sandały na słupku" });
    expect(await getDemoField(anna)).toMatchObject({
      text: "Złote sandały na słupku",
    });
    expect(await viewOf(kasia, subjectKey)).toMatchObject({
      state: "ACCEPTED",
      current: 1,
      versions: [{ output: { text: "Złote sandały" }, by: { name: "Anna" } }],
      accepted: { n: 1, by: { id: idOf(anna), name: "Anna" }, edited: true },
    });
    expect(await errorOf(acceptDemo(anna, { n: 7, text: "x" }))).toBe(
      "NOT_FOUND",
    );
  });

  it("an answer that does not fit, a failed call and a timeout are errors with a cost and an entry in the log (K9, K10, K14)", async () => {
    const reserved = async () => (await money(anna)).reserved;
    const cases = [
      {
        name: "schema",
        set: () => (fake.aiOutput = { text: "x".repeat(41) }),
        reason: "INVALID_OUTPUT",
        message: null,
      },
      {
        name: "check",
        set: () => (fake.aiOutput = { text: "bad" }),
        reason: "INVALID_OUTPUT",
        message: "odrzucone: bad",
      },
      {
        name: "check throws",
        set: () => (fake.aiOutput = { text: "throw" }),
        reason: "INVALID_OUTPUT",
        message: null,
      },
      {
        name: "402",
        set: () => (fake.mode.ai = "budget"),
        reason: "FAILED",
        message: null,
        cost: "none",
      },
      {
        name: "500",
        set: () => (fake.mode.ai = "down"),
        reason: "FAILED",
        message: null,
        cost: "reserved",
      },
      {
        name: "timeout",
        set: () => (fake.aiGate = new Promise(() => {})),
        task: { ...reply, timeoutMs: 300 },
        reason: "TIMEOUT",
        message: null,
        cost: "reserved",
      },
    ];
    let spent = 0;
    let calls = 0;
    for (const { name, set, reason, message, cost, task } of cases) {
      fake.reset();
      startQstash();
      fake.aiCostUsd = "0.001";
      set();
      const jobId = jobOf(await askReply(anna, task ?? reply));
      const amount = await reserved();
      await runTask(jobId, task ?? reply);
      calls += 1;
      const costMicroUsd =
        cost === "none" ? 0 : cost === "reserved" ? amount : 1000;
      spent += costMicroUsd;
      expect(results.at(-1), name).toEqual({
        status: "ERROR",
        reason,
        message,
      });
      expect(await viewOf(anna, KEY), name).toMatchObject({
        state: "ERROR",
        versions: [],
      });
      expect(await money(anna), name).toMatchObject({
        spent,
        calls,
        reserved: 0,
      });
      const entry = (await usageLog()).find(
        (e) =>
          Math.ceil(e.costUsd * 1e6 - 1e-6) === costMicroUsd &&
          e.outcome === reason,
      );
      expect(entry, name).toMatchObject({
        actor: idOf(anna),
        costSource: cost ? "ESTIMATE" : "GATEWAY",
      });
    }
    expect(await usageLog()).toHaveLength(cases.length);
    expect(logs()).toContain("ai budget exceeded at gateway");

    const unbuildable = {
      ...reply,
      build: () => {
        throw new Error(`build failed on ${SECRET}`);
      },
    };
    expect(await errorOf(askReply(anna, unbuildable))).toBe("EXTERNAL");
    expect(logs()).toContain("ai.estimate");

    // Neither the log of calls, nor the console, nor the proposal holds what was sent, answered or rejected.
    const written = [
      logs(),
      JSON.stringify(await usageLog()),
      JSON.stringify(await stored(KEY)),
    ].join("\n");
    for (const text of [SECRET, "odrzucone", "xxxxx"])
      expect(written).not.toContain(text);
  });

  it("a call is settled also when neither its log entry nor its version can be saved", async () => {
    fake.aiCostUsd = "0.001";
    // Both documents need a whole number here.
    const broken = { ...reply, version: 1.5 };
    await runTask(jobOf(await askReply(anna, broken)), broken);
    expect(await usageLog()).toEqual([]);
    expect(await money(anna)).toMatchObject({
      spent: 1000,
      calls: 1,
      reserved: 0,
    });
    expect((await viewOf(anna, KEY)).state).toBe("ERROR");
    expect(results).toEqual([
      { status: "ERROR", reason: "FAILED", message: null },
    ]);
  });

  it("a generation that hangs shows as an error and can be repeated, and its late result or failure changes nothing (K10)", async () => {
    const start = Date.parse("2026-12-15T12:00:00.000Z");
    for (const [round, outcome] of (["ok", "budget"] as const).entries()) {
      const at = start + round * 60 * MINUTE;
      setTime(at);
      results.length = 0;
      fake.aiRequests.length = 0;
      const { calls } = await money(anna);
      const late = jobOf(await askReply());
      let open = () => {};
      fake.aiGate = new Promise((resolve) => {
        open = resolve;
      });
      const working = runTask(late, reply);
      await vi.waitFor(() => expect(fake.aiRequests).toHaveLength(1));

      setTime(at + 2 * MINUTE);
      expect((await viewOf(anna, KEY)).state).toBe("ERROR");
      const next = jobOf(await askReply());
      expect(next).not.toBe(late);
      fake.mode.ai = outcome;
      open();
      await working;
      expect((await stored(KEY)).generating?.jobId, outcome).toBe(next);
      expect(await viewOf(anna, KEY), outcome).toMatchObject({
        state: "GENERATING",
      });
      expect(results).toEqual([]);
      // Dropped, but counted.
      expect(await money(anna)).toMatchObject({
        calls: (calls ?? 0) + 1,
        reservations: 1,
      });

      fake.mode.ai = "ok";
      fake.aiGate = null;
      await runTask(next, reply);
      expect((await viewOf(anna, KEY)).versions).toHaveLength(round + 1);
    }
  });

  it("closing an error shows the versions again, or nothing without them, and changes no other state", async () => {
    const fail = async () => {
      fake.mode.ai = "down";
      await runTask(jobOf(await askReply()), reply);
      fake.mode.ai = "ok";
      expect((await viewOf(anna, KEY)).state).toBe("ERROR");
    };
    const stateAfterDismiss = async () => {
      await dismissError(anna, KEY);
      return (await viewOf(anna, KEY)).state;
    };

    await dismissError(anna, KEY);
    expect(await stored(KEY)).toBeUndefined();
    await fail();
    expect(await stateAfterDismiss()).toBe("NONE");

    await runTask(jobOf(await askReply()), reply);
    await fail();
    expect(await stateAfterDismiss()).toBe("PROPOSAL");
    await markProposalAccepted(anna, KEY, 1, { edited: false });
    await fail();
    expect(await stateAfterDismiss()).toBe("ACCEPTED");
    expect(await stateAfterDismiss()).toBe("ACCEPTED");

    // A generation that runs is no error to close, and its result still comes.
    const jobId = jobOf(await askReply());
    expect(await stateAfterDismiss()).toBe("GENERATING");
    await runTask(jobId, reply);
    expect(await viewOf(anna, KEY)).toMatchObject({
      state: "PROPOSAL",
      current: 2,
      accepted: { n: 1 },
    });

    // A generation past its time shows as an error and is closed too.
    setTime(Date.now());
    const late = jobOf(await askReply());
    setTime(Date.now() + 2 * MINUTE);
    expect(await stateAfterDismiss()).toBe("PROPOSAL");
    await runTask(late, reply);
    expect((await viewOf(anna, KEY)).versions).toHaveLength(2);
  });

  it("the eleventh version removes the oldest one that is not accepted (K11)", async () => {
    for (let n = 1; n <= 12; n += 1) {
      fake.aiOutput = { text: `Wersja ${n}` };
      await runTask(jobOf(await askReply()), reply);
      if (n === 1) await markProposalAccepted(anna, KEY, 1, { edited: false });
    }
    const view = await viewOf(anna, KEY);
    expect(view.versions.map((v) => v.n)).toEqual([
      1, 4, 5, 6, 7, 8, 9, 10, 11, 12,
    ]);
    expect(view).toMatchObject({ state: "PROPOSAL", current: 12 });
  });

  it("a correction sends the previous version with the instruction (K13)", async () => {
    await runTask(jobOf(await askReply()), reply);
    const fix = { instruction: "krócej, bez słowa damskie", basedOn: 1 };
    const jobId = jobOf(
      await requestProposal(anna, reply, KEY, { text: SECRET }, fix),
    );
    expect(await viewOf(anna, KEY)).toMatchObject({
      state: "FIXING",
      instruction: fix.instruction,
    });
    await runTask(jobId, reply);
    const sent = JSON.stringify(fake.aiRequests[1].body.prompt);
    for (const text of [SECRET, "Propozycja AI", fix.instruction])
      expect(sent).toContain(text);
    expect((await stored(KEY)).versions[1]).toMatchObject({
      n: 2,
      ...fix,
      createdBy: idOf(anna),
    });
    expect(
      await errorOf(
        requestProposal(anna, reply, KEY, { text: "" }, { ...fix, basedOn: 9 }),
      ),
    ).toBe("NOT_FOUND");
    expect(logs()).not.toContain(fix.instruction);
  });

  it("asks for zero data retention only for a task that needs it, and never allows training (K17)", async () => {
    await runTask(jobOf(await askReply()), reply);
    const plain = { ...reply, zeroDataRetention: false };
    await runTask(jobOf(await askReply(anna, plain)), plain);
    expect(
      fake.aiRequests.map(
        ({ body }) => (body.providerOptions as { gateway: object }).gateway,
      ),
    ).toEqual([
      { disallowPromptTraining: true, zeroDataRetention: true },
      { disallowPromptTraining: true },
    ]);
  });

  it("the text model of dev goes without zero data retention, on production it stays", async () => {
    vi.stubEnv("AI_TEXT_MODEL", "google/gemini-2.5-flash");
    await runTask(jobOf(await askReply()), reply);
    for (const name of ["NODE_ENV", "NEXT_PUBLIC_NODE_ENV"]) {
      vi.stubEnv(name, "production");
      await runTask(jobOf(await askReply()), reply);
      vi.stubEnv(name, "test");
    }
    vi.unstubAllEnvs();
    const kept = { disallowPromptTraining: true, zeroDataRetention: true };
    expect(
      fake.aiRequests.map(
        ({ body }) => (body.providerOptions as { gateway: object }).gateway,
      ),
    ).toEqual([{ disallowPromptTraining: true }, kept, kept]);
  });

  it("a message that was not sent frees the money and the field, unless the worker already has the job", async () => {
    fake.mode.qstash = "down";
    expect(await errorOf(askReply())).toBe("EXTERNAL");
    expect((await viewOf(anna, KEY)).state).toBe("NONE");
    expect(await money(anna)).toMatchObject({ calls: 0, reservations: 0 });
    // No empty document stays behind: for a feature that starts a field once (F4) it would count as asked for.
    expect(await askedProposals(anna, [KEY])).toEqual(new Set());

    // The message arrives, only the answer of QStash is lost.
    fake.mode.qstash = "lost";
    expect(await generateDemo(anna, {})).toMatchObject({
      status: "GENERATING",
    });
    const { subjectKey } = await getDemoField(anna);
    expect(await viewOf(anna, subjectKey)).toMatchObject({
      state: "PROPOSAL",
      versions: [{ n: 1 }],
    });
    expect(await money(anna)).toMatchObject({ calls: 1, reservations: 0 });
  });

  it("an image goes to a private file with its size, quality and record, and the file of a removed version is deleted (F5 K3)", async () => {
    const photo = defineAiTask({
      ...base,
      id: "DEMO.photo",
      model: "photos",
      kind: "image",
      zeroDataRetention: false,
      build: (input: { text: string }) => ({ prompt: input.text }),
      size: () => "1280x1920" as const,
      record: (input: { text: string }) => ({ text: input.text }),
    });
    const jobs: string[] = [];
    for (let n = 1; n <= 11; n += 1) {
      const fix = n === 2 ? { instruction: "jaśniej", basedOn: 1 } : undefined;
      jobs.push(
        jobOf(await requestProposal(anna, photo, KEY, { text: "But" }, fix)),
      );
      await runTask(jobs[n - 1], photo);
    }
    // The size and the quality of the configuration reach the gateway.
    expect(fake.aiRequests[0]).toMatchObject({
      kind: "image",
      model: AI_MODELS.photos.model,
      body: {
        size: "1280x1920",
        providerOptions: {
          openai: { quality: AI_MODELS.photos.quality, outputFormat: "jpeg" },
        },
      },
    });
    // The correction sends the previous image as bytes.
    expect(fake.aiRequests[1].body.files).toHaveLength(1);
    // The fake answers PNG although JPEG was asked: the file keeps its own type.
    const [files] = await adminStorage
      .bucket()
      .getFiles({ prefix: `ai-proposals/${KEY}/` });
    expect(files.map((file) => file.name).sort()).toEqual(
      jobs
        .map((jobId, i) => `ai-proposals/${KEY}/${i + 1}-${jobId}.png`)
        .slice(1)
        .sort(),
    );
    const [first, again] = [await viewOf(anna, KEY), await viewOf(anna, KEY)];
    expect(first.versions[0].output).toEqual({ text: "But" });
    expect(first.versions[0].imageUrl).toContain("ai-proposals");
    expect(again.versions[0].imageUrl).toBe(first.versions[0].imageUrl);
  });

  it("the test task does not exist in production", async () => {
    const env = publicEnv as { nodeEnv: string | undefined };
    const before = env.nodeEnv;
    env.nodeEnv = "production";
    try {
      expect(findTask("DEMO.title")).toBeUndefined();
      expect(await errorOf(generateDemo(anna, {}))).toBe("NOT_FOUND");
      expect(await errorOf(getDemoField(anna))).toBe("NOT_FOUND");
    } finally {
      env.nodeEnv = before;
    }
    expect(findTask("DEMO.title")).toBeDefined();
  });

  it("a key without proposals is an empty field, in the order of the question", async () => {
    await runTask(jobOf(await askReply()), reply);
    const { proposals } = await getProposals(anna, ["none", KEY, "none"]);
    expect(proposals.map((p) => [p.subjectKey, p.state])).toEqual([
      ["none", "NONE"],
      [KEY, "PROPOSAL"],
      ["none", "NONE"],
    ]);
  });

  it("refuses every operation to a role without access to the panel", async () => {
    await runTask(jobOf(await askReply()), reply);
    const nobody: Actor = { kind: "user", userId: "x", role: "UNVERIFIED" };
    const operations = {
      requestProposal: () => askReply(nobody),
      getProposalVersion: () => getProposalVersion(nobody, KEY, 1),
      markProposalAccepted: () =>
        markProposalAccepted(nobody, KEY, 1, { edited: false }),
      dismissError: () => dismissError(nobody, KEY),
      getProposals: () => getProposals(nobody, [KEY]),
      findSimilarProducts: () =>
        findSimilarProducts(nobody, { categoryId: "sandals" }),
    };
    const refusals: Record<string, unknown> = {};
    for (const [name, call] of Object.entries(operations))
      refusals[name] = await errorOf(call());
    expect(refusals).toEqual(
      Object.fromEntries(
        Object.keys(operations).map((name) => [name, "FORBIDDEN"]),
      ),
    );
  });
});
