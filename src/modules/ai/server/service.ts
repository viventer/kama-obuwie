import "server-only";

import { executeJob } from "@/server/ai/job";
import { AiJobMessageSchema } from "@/server/ai/schemas";
import {
  getProposalVersion,
  markProposalAccepted,
  requestProposal,
} from "@/server/ai/service";
import type { RequestProposalResult } from "@/server/ai/types";
import type { Actor } from "@/server/auth/permissions";
import {
  type AcceptDemoInput,
  DemoOutputSchema,
  type GenerateDemoInput,
  type SaveDemoNoteInput,
} from "../schemas";
import { TEST_TASK_INPUT, testTask } from "../tasks/test-task";
import { demoOf } from "./demo";
import { findTask } from "./tasks";

/**
 * A QStash message of `POST /api/jobs/ai-proposals`, already checked by its signature. Throws only when the message
 * should come again; a message that does not fit is logged and dropped.
 */
export async function handleJob(body: unknown): Promise<void> {
  const message = AiJobMessageSchema.safeParse(body);
  if (!message.success) {
    console.error("ai.job message does not fit its schema, dropped");
    return;
  }
  await executeJob(message.data.jobId, findTask);
}

// ---------- The test task. In production every function refuses with AppError NOT_FOUND. ----------

export async function generateDemo(
  actor: Actor,
  { fix }: GenerateDemoInput,
): Promise<RequestProposalResult> {
  const { subjectKey } = demoOf(actor);
  return requestProposal(actor, testTask, subjectKey, TEST_TASK_INPUT, fix);
}

/**
 * Reads the version with `getProposalVersion` to work out `edited`, saves the text in the demo data of the person, then
 * calls `markProposalAccepted`.
 */
export async function acceptDemo(
  actor: Actor,
  { n, text }: AcceptDemoInput,
): Promise<void> {
  const { subjectKey, ref } = demoOf(actor);
  const version = await getProposalVersion(actor, subjectKey, n);
  const proposed = DemoOutputSchema.parse(version.output);
  await ref.set({ text }, { merge: true });
  await markProposalAccepted(actor, subjectKey, n, {
    edited: text !== proposed.text,
  });
}

export async function saveDemoNote(
  actor: Actor,
  { note }: SaveDemoNoteInput,
): Promise<void> {
  await demoOf(actor).ref.set({ note }, { merge: true });
}
