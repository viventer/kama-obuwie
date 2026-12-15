import "server-only";

import type { Actor } from "@/server/auth/permissions";
import type { ProposalFix } from "./schemas";
import type { AiTask, RequestProposalResult } from "./types";

/**
 * Starts one generation for a field and returns in under a second; the result comes to `aiProposals` (spec §3.2).
 *
 * - `input` is built on the server by the feature, never taken from the browser.
 * - `fix` is a correction of a saved version. Without it: a first generation or "Generuj ponownie".
 * - A field that already generates returns its running job and nothing new starts.
 * - Expected failures (no access, a version that is gone, the queue is down) are AppError with a Polish message.
 */
export async function requestProposal<Input>(
  _actor: Actor,
  _task: AiTask<Input>,
  _subjectKey: string,
  _input: Input,
  _fix?: ProposalFix,
): Promise<RequestProposalResult> {
  throw new Error("not implemented");
}

/**
 * Called by the accept action of a feature after it saved the result in its own data. `edited`: the person changed the
 * text first. AppError NOT_FOUND when the version is gone.
 */
export async function markProposalAccepted(
  _actor: Actor,
  _subjectKey: string,
  _n: number,
  _options: { edited: boolean },
): Promise<void> {
  throw new Error("not implemented");
}
