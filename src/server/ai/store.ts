/**
 * The only code that touches `aiProposals` in Firestore, `ai-proposals/` in Storage and `ai:job:*` in Redis
 * (spec §5.1, §5.3). Every change of a document is a transaction that checks `generating`.
 */
import "server-only";

import type { AiErrorReason, AiFeature, AiProposal } from "./schemas";
import type { AiJob } from "./types";

export type NewVersion = Omit<
  AiProposal["versions"][number],
  "n" | "imagePath"
> & { image: { bytes: Uint8Array; mediaType: string } | null };

/** Marks the field as generating, unless it already generates and has not expired. */
export async function startGenerating(
  _subjectKey: string,
  _feature: AiFeature,
  _generating: NonNullable<AiProposal["generating"]>,
): Promise<{ status: "started" } | { status: "busy"; jobId: string }> {
  throw new Error("not implemented");
}

/** The message was not sent: the field goes back to what it was. */
export async function cancelGenerating(
  _subjectKey: string,
  _jobId: string,
): Promise<void> {
  throw new Error("not implemented");
}

/** Adds the version and returns its number, or null when the field no longer waits for this job. */
export async function saveVersion(
  _subjectKey: string,
  _jobId: string,
  _version: NewVersion,
): Promise<number | null> {
  throw new Error("not implemented");
}

/** False when the field no longer waits for this job. */
export async function saveError(
  _subjectKey: string,
  _jobId: string,
  _reason: AiErrorReason,
): Promise<boolean> {
  throw new Error("not implemented");
}

/** AppError NOT_FOUND when the version is gone. */
export async function saveAccepted(
  _subjectKey: string,
  _accepted: NonNullable<AiProposal["accepted"]>,
): Promise<void> {
  throw new Error("not implemented");
}

/** In the order of the keys, null for a field without proposals. */
export async function readProposals(
  _subjectKeys: string[],
): Promise<Array<AiProposal | null>> {
  throw new Error("not implemented");
}

/** The input of the worker, kept for 10 minutes. */
export async function putJob(_job: AiJob): Promise<void> {
  throw new Error("not implemented");
}

/** GETDEL: only one delivery of the message gets the job. */
export async function takeJob(_jobId: string): Promise<AiJob | null> {
  throw new Error("not implemented");
}
