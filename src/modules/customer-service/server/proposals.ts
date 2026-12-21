import "server-only";

import type { AiVersionView, RequestProposalResult } from "@/server/ai/types";
import type { Actor } from "@/server/auth/permissions";
import type { ClaimChoices, Generation, ThreadAnswer } from "../schemas";
import type { ReplyVersionDetails } from "../types";

/**
 * Owner: AI1. Asks AI for a reply to the last message of the buyer: builds the input from the data of the thread, saves
 * GENERATING with `replySubjectKey` in `proposal` of the thread and only then calls `requestProposal` of F0. The order
 * matters: `applyReplyResult` looks for the thread by this key, and a quick result would find nothing. Afterwards LIMIT,
 * or ERROR when the call failed, replaces GENERATING, unless the key has changed. Called by the sync (as "System", with
 * the empty generation) and by the page. A chosen variant and the answers of the administrator stay in the input, also in
 * corrections (K6). AppError CONFLICT when `lastMessageFrom` is not BUYER, EXTERNAL when the conversation cannot be read.
 */
export async function requestReply(
  _actor: Actor,
  _threadId: string,
  _generation: Generation,
): Promise<RequestProposalResult> {
  throw new Error("not implemented");
}

/** Owner: AI1. Saves the choice (`variantSource: "HUMAN"`) and asks for the text of this variant. */
export async function chooseVariant(
  _actor: Actor,
  _threadId: string,
  _variantId: string,
): Promise<RequestProposalResult> {
  throw new Error("not implemented");
}

/** Owner: AI1. Saves the answers in the thread and asks for the text. */
export async function answerQuestions(
  _actor: Actor,
  _threadId: string,
  _answers: ThreadAnswer[],
): Promise<RequestProposalResult> {
  throw new Error("not implemented");
}

/** Owner: AI1. The message in "Uznaj reklamację", under `claimSubjectKey`. Does not change `proposal` of the thread. */
export async function requestClaimMessage(
  _actor: Actor,
  _threadId: string,
  _choices: ClaimChoices,
  _generation: Generation,
): Promise<RequestProposalResult> {
  throw new Error("not implemented");
}

/**
 * Owner: AI1. What the page shows around the versions of a reply. `versions` come from `getProposals`. A version whose
 * output does not fit `ReplyOutputSchema` (an older task) is left out. The values are read now with `readThreadContext`,
 * not when it was written; when Allegro does not answer, every version still comes back, with `values: []`.
 */
export async function getReplyVersions(
  _actor: Actor,
  _threadId: string,
  _versions: Pick<AiVersionView, "n" | "output">[],
): Promise<ReplyVersionDetails[]> {
  throw new Error("not implemented");
}
