import "server-only";

import { defineAiTask } from "@/server/ai/task";
import { ClaimOutputSchema } from "../schemas";

/** Owner: AI1. The message in "Uznaj reklamację", only a text (spec §7). Not registered yet, like `replyTask`. */
export const claimTask = defineAiTask({
  id: "F10.claim",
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
  output: () => ClaimOutputSchema,
});
