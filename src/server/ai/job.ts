import "server-only";

import {
  type CallUsage,
  GatewayCallError,
  generateImage,
  generateObject,
} from "@/integrations/ai/client";
import { logError } from "@/server/errors";
import { withoutMessage } from "./errors";
import { release, settle } from "./limits";
import { type AiModelConfig, modelOf, tokensCost, toMicroUsd } from "./models";
import { type LoadedRules, loadRules } from "./rules";
import type { AiErrorReason, AiProposal, AiUsage } from "./schemas";
import {
  readImage,
  readProposals,
  saveError,
  saveVersion,
  takeJob,
} from "./store";
import { buildTaskMessage } from "./task";
import type {
  AiImageSize,
  AiJob,
  AiMessage,
  AiTask,
  AiTaskResult,
} from "./types";
import { writeUsage } from "./usage";

/**
 * Carries out one job: takes it from Redis, calls the model, writes the log, settles the cost, saves the version or the
 * error, calls `onResult` (order: implementation.md §5, S1 rule 2).
 *
 * Throws only before the job is taken, so QStash delivers the message again. `findTask` is the registry of the module:
 * the engine knows no feature.
 */
export async function executeJob(
  jobId: string,
  findTask: (taskId: string) => AiTask | undefined,
): Promise<void> {
  const job = await takeJob(jobId);
  if (!job) return;

  let prepared: Prepared | null;
  try {
    prepared = await prepare(job, findTask(job.taskId));
  } catch (error) {
    // The code of a feature may have thrown it, with a text from its input.
    logError("ai.prepare", withoutMessage(error), jobId);
    await step("ai.release", jobId, () => release(job.reservation));
    await finishWithError(job, findTask(job.taskId), "FAILED", null);
    return;
  }
  if (!prepared) {
    await step("ai.release", jobId, () => release(job.reservation));
    return;
  }

  const { task } = prepared;
  const startedAt = Date.now();
  const answer = await callModel(job, prepared);
  const cost = costOf(answer, job, modelOf(task));
  await step("ai.writeUsage", jobId, () =>
    writeUsage(jobId, usageEntry(job, prepared, answer, cost, startedAt)),
  );
  await step("ai.settle", jobId, () =>
    settle(job.reservation, toMicroUsd(cost.costUsd)),
  );

  if (answer.outcome !== "OK") {
    await finishWithError(job, task, answer.outcome, answer.message);
    return;
  }
  const { output, image, usage } = answer;
  const saved = await step("ai.saveVersion", jobId, () =>
    saveVersion(job.subjectKey, jobId, {
      output,
      image,
      instruction: job.fix?.instruction ?? null,
      basedOn: job.fix?.basedOn ?? null,
      taskId: task.id,
      promptVersion: task.version,
      rulesVersion: prepared.rules?.version ?? null,
      model: usage.model,
      costUsd: cost.costUsd,
      createdBy: job.reservation.actorId,
    }),
  );
  if (!saved.ok) await finishWithError(job, task, "FAILED", null);
  else if (saved.value !== null)
    await report(job, task, { status: "OK", n: saved.value, output });
}

type Prepared = {
  task: AiTask;
  message: AiMessage & { system: string };
  images: Uint8Array[];
  /** Image tasks: `size` and `record` of the task, worked out before the call so a throwing task costs nothing. */
  image: { size: AiImageSize; record: unknown } | null;
  /** The rules of "Zasady AI" read for this call. Null for a task without them. */
  rules: LoadedRules | null;
};

/** Everything before the model is called. Null: the field no longer waits for this job. */
async function prepare(
  job: AiJob,
  task: AiTask | undefined,
): Promise<Prepared | null> {
  const [proposal] = await readProposals([job.subjectKey]);
  if (proposal?.generating?.jobId !== job.jobId) return null;
  if (!task) throw new Error("Unknown AI task");
  // Read here, so a failed read ends the job as an error before the model is called and frees the reservation
  // (F12 spec §7.2). Never the defaults instead: nobody would see which rules made the result.
  const rules = task.rules
    ? await loadRules(task.rules.area, task.rules.fields)
    : null;
  const message = buildTaskMessage(
    task,
    job.input,
    correctionOf(job, proposal),
    rules?.values,
  );
  const images = await Promise.all((message.images ?? []).map(readImage));
  const image =
    task.kind === "image"
      ? {
          size: task.size(job.input),
          // Saved in Firestore, which refuses undefined.
          record: JSON.parse(JSON.stringify(task.record(job.input) ?? null)),
        }
      : null;
  return { task, message, images, image, rules };
}

function correctionOf({ fix }: AiJob, proposal: AiProposal) {
  if (!fix) return undefined;
  const previous = proposal.versions.find(({ n }) => n === fix.basedOn);
  if (!previous) throw new Error("The corrected version is gone");
  return { instruction: fix.instruction, previous };
}

// ---------- The call ----------

type Answer =
  | {
      outcome: "OK";
      output: unknown;
      image: { bytes: Uint8Array; mediaType: string } | null;
      usage: CallUsage;
    }
  | {
      outcome: "INVALID_OUTPUT";
      /** The reason from `check`. Only for `onResult`. */
      message: string | null;
      usage: CallUsage;
    }
  | {
      outcome: "FAILED" | "TIMEOUT";
      message: null;
      usage: null;
      /** The model was refused, so the call cost nothing. */
      free: boolean;
    };

async function callModel(
  job: AiJob,
  { task, message, images, image }: Prepared,
): Promise<Answer> {
  const config = modelOf(task);
  const call = {
    model: config.model,
    fallbacks: config.fallbacks,
    system: message.system,
    prompt: message.prompt,
    images,
    zeroDataRetention: task.zeroDataRetention,
    signal: AbortSignal.timeout(task.timeoutMs),
  };
  try {
    if (task.kind === "image") {
      // `estimateCost` refuses a task with a model of another kind before anything is reserved.
      if (!image || config.kind !== "image")
        throw new Error(`AI task ${task.id} has a model of another kind`);
      const result = await generateImage({
        ...call,
        size: image.size,
        quality: config.quality,
      });
      return result.status === "ok"
        ? {
            outcome: "OK",
            output: image.record,
            image: result.image,
            usage: result.usage,
          }
        : { outcome: "INVALID_OUTPUT", message: null, usage: result.usage };
    }
    const result = await generateObject({
      ...call,
      schema: task.output(job.input),
      maxOutputTokens: task.maxOutputTokens,
      reasoning: task.reasoning,
    });
    if (result.status === "invalid")
      return { outcome: "INVALID_OUTPUT", message: null, usage: result.usage };
    const checked = runCheck(job, () => task.check?.(result.output, job.input));
    return checked.ok
      ? {
          outcome: "OK",
          output: result.output,
          image: null,
          usage: result.usage,
        }
      : {
          outcome: "INVALID_OUTPUT",
          message: checked.message,
          usage: result.usage,
        };
  } catch (error) {
    const known = error instanceof GatewayCallError ? error : null;
    logError(
      known?.reason === "budget" ? "ai budget exceeded at gateway" : "ai.call",
      known ?? withoutMessage(error),
      job.jobId,
    );
    return {
      outcome: known?.reason === "timeout" ? "TIMEOUT" : "FAILED",
      message: null,
      usage: null,
      free: known?.free ?? false,
    };
  }
}

/** A `check` that throws rejects the answer: the answer is paid, so it must still be settled with its real cost. */
function runCheck(
  job: AiJob,
  check: () => string | null | undefined,
): { ok: true } | { ok: false; message: string | null } {
  try {
    const message = check() ?? null;
    return message === null ? { ok: true } : { ok: false, message };
  } catch (error) {
    logError("ai.check", withoutMessage(error), job.jobId);
    return { ok: false, message: null };
  }
}

// ---------- Money and the log ----------

type Cost = Pick<AiUsage, "costUsd" | "costSource">;

function costOf(answer: Answer, job: AiJob, config: AiModelConfig): Cost {
  const reservedUsd = job.reservation.amountMicroUsd / 1_000_000;
  // Without an answer nobody knows whether the provider counted the call, so it costs all that was reserved.
  if (!answer.usage)
    return { costUsd: answer.free ? 0 : reservedUsd, costSource: "ESTIMATE" };
  const { costUsd, tokensIn, tokensOut } = answer.usage;
  if (costUsd !== null) return { costUsd, costSource: "GATEWAY" };
  if (config.kind === "image" || tokensIn === null || tokensOut === null)
    return { costUsd: reservedUsd, costSource: "ESTIMATE" };
  return {
    costUsd: tokensCost(config, { tokensIn, tokensOut }),
    costSource: "ESTIMATE",
  };
}

function usageEntry(
  { reservation }: AiJob,
  { task, rules }: Prepared,
  { outcome, usage, ...answer }: Answer,
  cost: Cost,
  startedAt: number,
): AiUsage {
  const now = new Date();
  const expireAt = new Date(now);
  expireAt.setUTCMonth(expireAt.getUTCMonth() + 13);
  return {
    at: now.toISOString(),
    month: reservation.month,
    day: reservation.day,
    actor: reservation.actorId,
    feature: task.feature,
    taskId: task.id,
    promptVersion: task.version,
    rulesVersion: rules?.version ?? null,
    model: usage?.model ?? modelOf(task).model,
    generationId: usage?.generationId ?? null,
    tokensIn: usage?.tokensIn ?? 0,
    tokensOut: usage?.tokensOut ?? 0,
    images: "image" in answer && answer.image ? 1 : 0,
    ...cost,
    outcome,
    durationMs: now.getTime() - startedAt,
    expireAt,
  };
}

// ---------- The end ----------

async function finishWithError(
  job: AiJob,
  task: AiTask | undefined,
  reason: AiErrorReason,
  message: string | null,
): Promise<void> {
  const saved = await step("ai.saveError", job.jobId, () =>
    saveError(job.subjectKey, job.jobId, reason),
  );
  if (task && saved.ok && saved.value)
    await report(job, task, { status: "ERROR", reason, message });
}

async function report(
  job: AiJob,
  task: AiTask,
  result: AiTaskResult,
): Promise<void> {
  try {
    // The registry holds tasks of every output type; this result was made by this task.
    await task.onResult?.(job.subjectKey, result as AiTaskResult<null>);
  } catch (error) {
    logError("ai.onResult", withoutMessage(error), job.jobId);
  }
}

/** After the job is taken nothing may throw: the steps that follow still have to run, and no message comes again. */
async function step<T>(
  operation: string,
  jobId: string,
  run: () => Promise<T>,
): Promise<{ ok: true; value: T } | { ok: false }> {
  try {
    return { ok: true, value: await run() };
  } catch (error) {
    logError(operation, error, jobId);
    return { ok: false };
  }
}
