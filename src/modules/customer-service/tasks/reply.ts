import "server-only";

import { defineAiTask } from "@/server/ai/task";
import { ReplyOutputSchema } from "../schemas";
import { applyReplyResult } from "../server/reply-result";

/**
 * Owner: AI1. A reply in a thread (spec §7). Not registered in src/modules/ai/server/tasks.ts yet, so nothing runs it. To
 * add: the type of the input, the prompt, `rules` of the area "replies" with `system(rules)` (F12 spec §7.1) and `check`.
 */
export const replyTask = defineAiTask({
  id: "F10.reply",
  feature: "F10",
  version: 1,
  model: "replies",
  kind: "text",
  zeroDataRetention: true,
  timeoutMs: 60_000,
  maxOutputTokens: 4000,
  system: "",
  build: (_input: unknown) => {
    throw new Error("not implemented");
  },
  output: () => ReplyOutputSchema,
  onResult: applyReplyResult,
});
