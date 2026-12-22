import "server-only";

import type { AiTaskResult } from "@/server/ai/types";
import { adminDB } from "@/server/firebase";
import {
  CUSTOMER_THREADS_COLLECTION,
  type CustomerThread,
  CustomerThreadSchema,
  type ReplyOutput,
} from "../schemas";
import { refreshSummary } from "./summary";

type Proposal = NonNullable<CustomerThread["proposal"]>;

/** The proposal of the thread after the model answered, from what was saved before the call. */
function proposalAfter(
  before: Proposal,
  result: AiTaskResult<ReplyOutput>,
  now: string,
): Proposal {
  if (result.status === "ERROR")
    return { ...before, status: "ERROR", since: now };
  const { answer } = result.output;
  switch (answer.kind) {
    case "REPLY":
      return {
        ...before,
        status: "READY",
        since: now,
        templateId: answer.templateId,
        variantId: answer.variantId,
        // The data chose it, unless the person did: only they can leave `HUMAN` in the proposal before the call.
        variantSource:
          answer.variantId === null
            ? null
            : before.variantSource === "HUMAN" &&
                before.variantId === answer.variantId
              ? "HUMAN"
              : "DATA",
      };
    // The choice of a person stays, so a correction still writes that variant (K6).
    case "QUESTIONS":
      return { ...before, status: "QUESTIONS", since: now };
    case "VARIANT_CHOICE":
      return {
        ...before,
        status: "VARIANT_CHOICE",
        since: now,
        templateId: answer.templateId,
        variantId: null,
        variantSource: null,
      };
  }
}

/**
 * `onResult` of `F10.reply`: sets `proposal.status`, the template and the variant of the thread whose `proposal.subjectKey`
 * is this one, then refreshes the indicator. Does nothing when no thread has the key any more: the result is for an older
 * message (K22). Never writes the text of the proposal (K21): it is only in `aiProposals`.
 */
export async function applyReplyResult(
  subjectKey: string,
  result: AiTaskResult<ReplyOutput>,
): Promise<void> {
  const found = await adminDB
    .collection(CUSTOMER_THREADS_COLLECTION)
    .where("proposal.subjectKey", "==", subjectKey)
    .limit(1)
    .get();
  const reference = found.docs[0]?.ref;
  if (!reference) return;

  const changed = await adminDB.runTransaction(async (transaction) => {
    // The key is read again here: a new message of the buyer may have cleared the proposal since the query.
    const parsed = CustomerThreadSchema.shape.proposal.safeParse(
      (await transaction.get(reference)).data()?.proposal,
    );
    const proposal = parsed.success ? parsed.data : null;
    if (!proposal || proposal.subjectKey !== subjectKey) return false;
    const now = new Date().toISOString();
    transaction.update(reference, {
      proposal: proposalAfter(proposal, result, now),
      updatedAt: now,
    });
    return true;
  });
  if (changed) await refreshSummary();
}
