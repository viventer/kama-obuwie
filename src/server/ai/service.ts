import "server-only";

import { randomUUID } from "node:crypto";
import { Client } from "@upstash/qstash";
import { type Actor, authorize } from "@/server/auth/permissions";
import { getQstashEnv } from "@/server/env";
import { AppError, logError } from "@/server/errors";
import { getInternalBaseUrl } from "@/server/jobs/internalBaseUrl";
import { withoutMessage } from "./errors";
import { actorIdOf, periodOf, release, reserve } from "./limits";
import { estimateCost, toMicroUsd } from "./models";
import {
  type ProposalFix,
  ProposalFixSchema,
  SubjectKeySchema,
} from "./schemas";
import {
  type BeforeGenerating,
  cancelGenerating,
  clearError,
  putJob,
  readProposals,
  runningGeneration,
  saveAccepted,
  startGenerating,
  takeJob,
  versionNotFound,
} from "./store";
import type {
  AiCorrection,
  AiReservation,
  AiTask,
  AiVersionContent,
  RequestProposalResult,
} from "./types";

/** After the time limit of a task: then a generation shows as failed. */
const GENERATING_SPARE_MS = 60_000;
/** After the time limit of a task: then the reservation belongs to a call nobody will settle. */
const RESERVATION_SPARE_MS = 5 * 60_000;

/**
 * Starts one generation for a field and returns in under a second; the result comes to `aiProposals` (spec §3.2).
 *
 * - `input` is built on the server by the feature, never taken from the browser.
 * - `fix` is a correction of a saved version. Without it: a first generation or "Generuj ponownie".
 * - A field that already generates returns its running job and nothing new starts.
 * - Expected failures (no access, a version that is gone, the queue is down) are AppError with a Polish message.
 */
export async function requestProposal<Input>(
  actor: Actor,
  task: AiTask<Input>,
  subjectKey: string,
  input: Input,
  fix?: ProposalFix,
): Promise<RequestProposalResult> {
  authorize(actor, "panel.access");
  SubjectKeySchema.parse(subjectKey);
  const correctionOf = fix ? parseFix(fix) : null;
  const correction = correctionOf
    ? {
        instruction: correctionOf.instruction,
        previous: await getProposalVersion(
          actor,
          subjectKey,
          correctionOf.basedOn,
        ),
      }
    : undefined;

  const now = new Date();
  const { day, month, resetsAt } = periodOf(now);
  const jobId = randomUUID();
  const reservation: AiReservation = {
    jobId,
    actorId: actorIdOf(actor),
    day,
    month,
    amountMicroUsd: amountToReserve(task, subjectKey, input, correction),
    expiresAt: now.getTime() + task.timeoutMs + RESERVATION_SPARE_MS,
  };

  let before: BeforeGenerating = { generating: null, error: null };
  try {
    const place = await reserve(reservation, now, task.kind);
    if (place.status === "LIMIT") {
      const [proposal] = await readProposals([subjectKey]);
      const running = runningGeneration(proposal, now);
      return running
        ? { status: "GENERATING", jobId: running.jobId }
        : {
            status: "LIMIT",
            scope: place.scope,
            resetsAt: place.scope === "USER" ? resetsAt.user : resetsAt.company,
          };
    }
    const started = await startGenerating(subjectKey, task.feature, {
      jobId,
      startedAt: now.toISOString(),
      expiresAt: new Date(
        now.getTime() + task.timeoutMs + GENERATING_SPARE_MS,
      ).toISOString(),
      by: reservation.actorId,
      instruction: correctionOf?.instruction ?? null,
      basedOn: correctionOf?.basedOn ?? null,
    });
    if (started.status === "busy") {
      await undo([release(reservation)]);
      return { status: "GENERATING", jobId: started.jobId };
    }
    before = started.before;
    await putJob({
      jobId,
      taskId: task.id,
      subjectKey,
      input,
      fix: correctionOf,
      reservation,
    });
    await send(jobId);
    return { status: "GENERATING", jobId };
  } catch (error) {
    logError("ai.request", error, subjectKey);
    // A failed send may still have arrived. The worker and this request both take the job, and only one gets it.
    if (error instanceof SendError && !(await takeBack(jobId)))
      return { status: "GENERATING", jobId };
    await undo([
      release(reservation),
      cancelGenerating(subjectKey, jobId, before),
    ]);
    throw requestFailed();
  }
}

const requestFailed = () =>
  new AppError(
    "EXTERNAL",
    "Nie udało się wygenerować propozycji. Spróbuj ponownie.",
  );

/** The client calls a text model once more after a failure, and both calls may cost money (spec D20). */
const TEXT_ATTEMPTS = 2;

function amountToReserve<Input>(
  task: AiTask<Input>,
  subjectKey: string,
  input: Input,
  correction: AiCorrection | undefined,
): number {
  try {
    const attempts = task.kind === "text" ? TEXT_ATTEMPTS : 1;
    return toMicroUsd(attempts * estimateCost(task, input, correction));
  } catch (error) {
    logError("ai.estimate", withoutMessage(error), subjectKey);
    throw requestFailed();
  }
}

function parseFix(fix: ProposalFix): ProposalFix {
  const parsed = ProposalFixSchema.safeParse(fix);
  if (!parsed.success)
    throw new AppError(
      "INVALID",
      "Napisz, co poprawić. Polecenie może mieć najwyżej 500 znaków.",
    );
  return parsed.data;
}

/**
 * True when the job is ours again, so the model will not be called. When Redis does not answer, nobody knows, and the
 * money stays reserved: the field shows an error after its time.
 */
async function takeBack(jobId: string): Promise<boolean> {
  try {
    return (await takeJob(jobId)) !== null;
  } catch (error) {
    logError("ai.takeBack", error, jobId);
    return false;
  }
}

/** Every step runs, also when another one fails. */
async function undo(steps: Promise<void>[]): Promise<void> {
  for (const step of await Promise.allSettled(steps))
    if (step.status === "rejected") logError("ai.undo", step.reason);
}

class SendError extends Error {
  constructor(cause: unknown) {
    super(
      `QStash did not confirm the message: ${cause instanceof Error ? cause.message : typeof cause}`,
    );
    this.name = "SendError";
  }
}

let client: Client | undefined;

/** Like in background actions: the repeats of the shared client hold a click for seconds while QStash is down. */
function qstash(): Client {
  client ??= new Client({
    token: getQstashEnv().QSTASH_TOKEN,
    retry: { retries: 3, backoff: () => 150 },
  });
  return client;
}

async function send(jobId: string): Promise<void> {
  try {
    await qstash().publishJSON({
      url: `${getInternalBaseUrl()}/api/jobs/ai-proposals`,
      body: { jobId },
      // Only for the delivery: the worker takes the job once and answers 200 whatever the model does.
      retries: 3,
      deduplicationId: jobId,
    });
  } catch (error) {
    throw new SendError(error);
  }
}

/**
 * The keys that have a proposal document, whatever its state: a generation was asked for at least once. For a feature
 * that starts generations by itself and must do it only once (F4). Not for a choice the person makes.
 */
export async function askedProposals(
  actor: Actor,
  subjectKeys: string[],
): Promise<Set<string>> {
  authorize(actor, "panel.access");
  if (subjectKeys.length === 0) return new Set();
  const proposals = await readProposals(subjectKeys);
  return new Set(subjectKeys.filter((_, index) => proposals[index]));
}

/**
 * A saved version, for the accept action of a feature: to copy the image (F5) or to work out `edited`. The feature
 * parses `output` with the schema of its task. AppError NOT_FOUND when the version is gone.
 */
export async function getProposalVersion(
  actor: Actor,
  subjectKey: string,
  n: number,
): Promise<AiVersionContent> {
  authorize(actor, "panel.access");
  const [proposal] = await readProposals([subjectKey]);
  const version = proposal?.versions.find((candidate) => candidate.n === n);
  if (!version) throw versionNotFound();
  const { output, imagePath, createdAt } = version;
  return { output, imagePath, createdAt };
}

/** The instructions that led to version `n`, the newest first. Empty when it is no correction or is gone. */
export async function getProposalInstructions(
  actor: Actor,
  subjectKey: string,
  n: number,
): Promise<string[]> {
  authorize(actor, "panel.access");
  const [proposal] = await readProposals([subjectKey]);
  const versionOf = (wanted: number | null) =>
    proposal?.versions.find((version) => version.n === wanted);
  const instructions: string[] = [];
  for (
    let version = versionOf(n);
    version;
    version = versionOf(version.basedOn)
  )
    if (version.instruction) instructions.push(version.instruction);
  return instructions;
}

/**
 * "Anuluj" on a failed generation: the error goes, and the field shows its versions again, or nothing when there are
 * none. Does nothing in another state, so a second click or a stale page is harmless. The money of the failed call
 * stays spent, and a late result of an expired generation is dropped.
 */
export async function dismissError(
  actor: Actor,
  subjectKey: string,
): Promise<void> {
  authorize(actor, "panel.access");
  SubjectKeySchema.parse(subjectKey);
  await clearError(subjectKey);
}

/**
 * Called by the accept action of a feature after it saved the result in its own data. `edited`: the person changed the
 * text first. AppError NOT_FOUND when the version is gone.
 */
export async function markProposalAccepted(
  actor: Actor,
  subjectKey: string,
  n: number,
  { edited }: { edited: boolean },
): Promise<void> {
  authorize(actor, "panel.access");
  await saveAccepted(subjectKey, {
    n,
    by: actorIdOf(actor),
    at: new Date().toISOString(),
    edited,
  });
}
