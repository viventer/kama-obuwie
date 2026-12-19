import { randomUUID } from "node:crypto";
import { vi } from "vitest";
import { POST as jobRoute } from "@/app/api/jobs/ai-proposals/route";
import { getProposals } from "@/modules/ai/server/queries";
import { executeJob } from "@/server/ai/job";
import { AI_LIMITS, periodOf } from "@/server/ai/limits";
import type { AiProposal, AiUsage } from "@/server/ai/schemas";
import { storedProposal } from "@/server/ai/store";
import type {
  AiProposalView,
  AiReservation,
  AiTask,
  RequestProposalResult,
} from "@/server/ai/types";
import { storedUsage } from "@/server/ai/usage";
import type { Actor } from "@/server/auth/permissions";
import { adminDB } from "@/server/firebase";
import { signedQstashRequest } from "../support/qstash";
import { testRedis } from "../support/redis";
import { callRouteWithRequest } from "../support/route";
import { fake } from "./fakeServices";

const JOB_URL = "http://localhost:3000/api/jobs/ai-proposals";

/** QStash accepts messages, so a generation starts. A test delivers them with `deliver` or `runTask`. */
export function startQstash(): void {
  fake.mode.qstash = "ok";
  fake.deliverQstash = ({ jobId }) => deliver(String(jobId));
}

/** Delivers a signed message to the worker route, as QStash does. Returns the status. */
export async function deliver(jobId: string): Promise<number> {
  const result = await callRouteWithRequest(
    jobRoute,
    signedQstashRequest(JOB_URL, { jobId }),
  );
  return result.status;
}

/** For tasks of a test, which are not in the registry of the module. */
export const runTask = <Input>(jobId: string, task: AiTask<Input>) =>
  executeJob(jobId, (id) => (id === task.id ? (task as AiTask) : undefined));

export async function panelUser(firstName: string): Promise<Actor> {
  const userId = `user-${randomUUID()}`;
  await adminDB
    .collection("users")
    .doc(userId)
    .set({ email: `${firstName.toLowerCase()}@test.local`, firstName });
  return { kind: "user", userId, role: "VERIFIED" };
}

export const idOf = (actor: Actor) =>
  actor.kind === "system" ? "system" : actor.userId;

export function jobOf(result: RequestProposalResult): string {
  if (result.status !== "GENERATING")
    throw new Error(`no job: ${JSON.stringify(result)}`);
  return result.jobId;
}

/** Entries of the usage log, as left by earlier calls of the actor today. */
export async function pastUsage(
  actor: Actor,
  costUsd: number,
  calls = 1,
): Promise<void> {
  const now = new Date();
  const { day, month } = periodOf(now);
  const batch = adminDB.batch();
  for (let call = 0; call < calls; call += 1)
    batch.set(adminDB.collection("aiUsage").doc(), {
      at: now.toISOString(),
      day,
      month,
      actor: idOf(actor),
      feature: "DEMO",
      taskId: "DEMO.past",
      promptVersion: 1,
      rulesVersion: null,
      model: "test/model",
      generationId: null,
      tokensIn: 1,
      tokensOut: 1,
      images: 0,
      costUsd: costUsd / calls,
      costSource: "GATEWAY",
      outcome: "OK",
      durationMs: 1,
      expireAt: now,
    } satisfies AiUsage);
  await batch.commit();
}

/** The log without the entries of `pastUsage`. */
export async function usageLog(): Promise<AiUsage[]> {
  const { docs } = await adminDB.collection("aiUsage").get();
  return docs
    .map((doc) => storedUsage(doc.data()))
    .filter((entry) => entry.taskId !== "DEMO.past");
}

export async function stored(subjectKey: string): Promise<AiProposal> {
  const doc = await adminDB.collection("aiProposals").doc(subjectKey).get();
  return storedProposal(doc.data()) as AiProposal;
}

export async function viewOf(
  actor: Actor,
  subjectKey: string,
): Promise<AiProposalView> {
  return (await getProposals(actor, [subjectKey])).proposals[0];
}

/** What the limits see at a time, in micro-dollars. Null: the counter does not exist. */
export async function money(actor: Actor, at = new Date()) {
  const redis = testRedis();
  const { day, month } = periodOf(at);
  const [spent, userSpent, calls] = await redis.mget<(number | null)[]>(
    `ai:spend:month:${month}`,
    `ai:spend:user:${idOf(actor)}:${day}`,
    `ai:calls:user:${idOf(actor)}:${day}`,
  );
  const reservations = Object.values(
    (await redis.hgetall<Record<string, AiReservation>>("ai:reservations")) ??
      {},
  );
  return {
    spent,
    userSpent,
    calls,
    reserved: reservations.reduce((sum, r) => sum + r.amountMicroUsd, 0),
    reservations: reservations.length,
  };
}

export const COMPANY_LIMIT = AI_LIMITS.companyMonthUsd * 1_000_000;

/** Redis loses the counters and the reservations. */
export async function loseCounters(): Promise<void> {
  const redis = testRedis();
  const counters = await Promise.all([
    redis.keys("ai:spend:*"),
    redis.keys("ai:calls:*"),
  ]);
  await redis.del("ai:reservations", ...counters.flat());
}

export function setTime(iso: string | number): void {
  if (!vi.isFakeTimers()) vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(new Date(iso));
}

/** Everything written to the console since `watchLogs`. */
export function watchLogs(): () => string {
  const spies = (["log", "warn", "error"] as const).map((method) =>
    vi.spyOn(console, method).mockImplementation(() => {}),
  );
  return () =>
    spies
      .flatMap((spy) => spy.mock.calls)
      .flat()
      .map(String)
      .join("\n");
}
