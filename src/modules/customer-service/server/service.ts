import "server-only";

import type { Actor } from "@/server/auth/permissions";
import type {
  AcceptClaim,
  ResolveThread,
  SaveNote,
  SendMessage,
  SetReminder,
} from "../schemas";
import type { AcceptClaimResult, SendMessageResult } from "../types";

export { claimTask } from "../tasks/claim";
export { replyTask } from "../tasks/reply";
export {
  answerQuestions,
  chooseVariant,
  requestClaimMessage,
  requestReply,
} from "./proposals";
export { syncCustomerService } from "./sync";
export { saveVariant } from "./templates";

// Everything below is owned by S1. The functions that send something to a buyer take only an actor with a session and
// refuse "System" (K3), and a text with `unfilledFields` (K18).

/**
 * Sends a message. First reads what came after `lastSeenMessageId`: our own message with the same text means that an
 * earlier try arrived, so nothing is sent again (K9); a message of the buyer gives NEW_MESSAGE. A `proposal` whose key is
 * not of this thread (`isSubjectKeyOf`) is AppError INVALID; that of an older message is fine. After the sending: the
 * state of the thread, `replyLog` (K14), `markProposalAccepted` (K24) and "read" in Allegro, whose failures are warnings.
 *
 * Messages end as RESOLVED, discussions and claims stay TO_REPLY until somebody marks them (K8).
 */
export async function sendMessage(
  _actor: Actor,
  _input: SendMessage,
): Promise<SendMessageResult> {
  throw new Error("not implemented");
}

/** AppError CONFLICT for a claim without a decision (K19). */
export async function resolveThread(
  _actor: Actor,
  _input: ResolveThread,
): Promise<void> {
  throw new Error("not implemented");
}

/** Only messages. */
export async function markNoReplyNeeded(
  _actor: Actor,
  _threadId: string,
): Promise<void> {
  throw new Error("not implemented");
}

/** "Cofnij": NO_REPLY_NEEDED is TO_REPLY again. Does nothing in another state. */
export async function undoNoReplyNeeded(
  _actor: Actor,
  _threadId: string,
): Promise<void> {
  throw new Error("not implemented");
}

export async function setReminder(
  _actor: Actor,
  _input: SetReminder,
): Promise<void> {
  throw new Error("not implemented");
}

export async function saveNote(_actor: Actor, _input: SaveNote): Promise<void> {
  throw new Error("not implemented");
}

/**
 * "Uznaj reklamację" (spec §3.6). Refuses a partial refund above the value of the claimed pieces (K12), a
 * `proposal` of another thread (`isSubjectKeyOf`) and the free return when Allegro does not offer it (K11). With a return
 * sends only the request and sets the reminder (K10). Never repeats a decision: a status other than CLAIM_SUBMITTED
 * means that it is made (K9).
 */
export async function acceptClaim(
  _actor: Actor,
  _input: AcceptClaim,
): Promise<AcceptClaimResult> {
  throw new Error("not implemented");
}

/** "Dokończ": sends only the decision, from `claimProgress`. First checks whether it did not arrive after all. */
export async function finishClaim(
  _actor: Actor,
  _threadId: string,
): Promise<AcceptClaimResult> {
  throw new Error("not implemented");
}

/**
 * The page calls it when a thread is opened and every minute after that; the mark goes away after 2 minutes. Returns the
 * first name of someone else who has it open.
 */
export async function markThreadOpened(
  _actor: Actor,
  _threadId: string,
): Promise<{ openedBy: string | null }> {
  throw new Error("not implemented");
}
