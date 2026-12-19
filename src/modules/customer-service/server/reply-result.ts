import "server-only";

import type { AiTaskResult } from "@/server/ai/types";
import type { ReplyOutput } from "../schemas";

/**
 * Owner: AI1. `onResult` of `F10.reply`: sets `proposal.status`, the template and the variant of the thread whose
 * `proposal.subjectKey` is this one, then refreshes the indicator. Does nothing when no thread has the key any more: the
 * result is for an older message (K22). In its own file, because proposals.ts imports the task and the task this.
 */
export async function applyReplyResult(
  _subjectKey: string,
  _result: AiTaskResult<ReplyOutput>,
): Promise<void> {
  throw new Error("not implemented");
}
