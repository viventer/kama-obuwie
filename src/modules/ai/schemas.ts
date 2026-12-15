import { z } from "zod";
import { ProposalFixSchema } from "@/server/ai/schemas";

/**
 * The test task and its page, `/admin-panel/dev/ai`. They exist only outside production. A feature has the same three
 * parts in its own module: the result of its task, a generate action and an accept action.
 */

/** The result of the test task. */
export const DemoOutputSchema = z.object({
  text: z.string().trim().min(1).max(300),
});

export const GenerateDemoSchema = z.object({
  fix: ProposalFixSchema.optional(),
});

/** `text` is what stands in the field, so `edited` is worked out on the server. */
export const AcceptDemoSchema = z.object({
  n: z.number().int().positive(),
  text: z.string().trim().min(1).max(300),
});

/** Another field of the page, saved while AI works: shows that generating blocks nothing. */
export const SaveDemoNoteSchema = z.object({ note: z.string().max(300) });

export type DemoOutput = z.output<typeof DemoOutputSchema>;
export type GenerateDemoInput = z.output<typeof GenerateDemoSchema>;
export type AcceptDemoInput = z.output<typeof AcceptDemoSchema>;
export type SaveDemoNoteInput = z.output<typeof SaveDemoNoteSchema>;

/** What the page reads: the accepted text and the note, per person. */
export type DemoField = { subjectKey: string; text: string; note: string };
