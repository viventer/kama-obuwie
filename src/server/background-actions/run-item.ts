import "server-only";

import { z } from "zod";
import type { BackgroundOperation, JobMessage } from "./types";

/** The body of a QStash message to `POST /api/jobs/background-actions`. */
export const JobMessageSchema = z.discriminatedUnion("kind", [
  z.object({
    kind: z.literal("item"),
    actionId: z.string().min(1),
    type: z.string().min(1),
    key: z.string().min(1),
  }),
  z.object({
    kind: z.literal("watchdog"),
    actionId: z.string().min(1),
    type: z.string().min(1),
  }),
]) satisfies z.ZodType<JobMessage>;

/** One attempt at one item: claim, verify when needed, perform, save the outcome, schedule the next attempt. */
export async function runItem(
  _operation: BackgroundOperation,
  _message: Extract<JobMessage, { kind: "item" }>,
): Promise<void> {
  throw new Error("not implemented");
}
