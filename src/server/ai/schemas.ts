import { z } from "zod";

/**
 * What the engine saves and accepts (F0 spec §5). Firestore returns `expireAt` as a Timestamp, so stored documents are
 * read with `readDocument` and these types, not with `parse`; the schemas check what is written.
 */

/** Built by the feature, e.g. `draft_8Fq2_title_c1`. Also the document id and a part of the Storage path. */
export const SubjectKeySchema = z.string().regex(/^[A-Za-z0-9_-]{1,200}$/);

/** "Co poprawić?" */
export const ProposalInstructionSchema = z.string().trim().min(1).max(500);

/** A correction: what to change and in which version. Feature actions take it as an optional field of their input. */
export const ProposalFixSchema = z.object({
  instruction: ProposalInstructionSchema,
  basedOn: z.number().int().positive(),
});

export const ProposalKeysSchema = z.array(SubjectKeySchema).min(1).max(50);

/** `GET /api/ai/proposals?keys=a,b` */
export const ProposalsQuerySchema = z.object({
  keys: z
    .string()
    .transform((keys) => keys.split(","))
    .pipe(ProposalKeysSchema),
});

/** The QStash message of `POST /api/jobs/ai-proposals`. The input of the task stays in Redis. */
export const AiJobMessageSchema = z.object({ jobId: z.uuid() });

/** "DEMO" is the test task, which exists only outside production. */
export const AiFeatureSchema = z.enum(["F2", "F3", "F4", "F5", "F10", "DEMO"]);

export const AiErrorReasonSchema = z.enum([
  "FAILED",
  "INVALID_OUTPUT",
  "TIMEOUT",
]);

/**
 * The version of `aiRules/{area}` the call used (F12 spec §6.3): 0 for the defaults from code, null for a task without
 * rules. Entries saved before F12 have no field: `storedProposal` and `storedUsage` read it as null, and a rewritten
 * proposal document gets it.
 */
const RulesVersionUsedSchema = z
  .number()
  .int()
  .nonnegative()
  .nullable()
  .default(null);

export const AiProposalVersionSchema = z.object({
  /** 1, 2, 3… Never used again, also after old versions are removed. */
  n: z.number().int().positive(),
  /** Fits the schema of the task, and the feature reads it with that schema. For images: what `record` of the task returned. */
  output: z.unknown(),
  /** `ai-proposals/{subjectKey}/{n}-{jobId}.{jpg|png|webp}` in Storage, image tasks only. */
  imagePath: z.string().nullable(),
  instruction: z.string().max(500).nullable(),
  /** The corrected version. */
  basedOn: z.number().int().nullable(),
  taskId: z.string(),
  promptVersion: z.number().int(),
  rulesVersion: RulesVersionUsedSchema,
  model: z.string(),
  costUsd: z.number(),
  /** A user id or "system". */
  createdBy: z.string(),
  createdAt: z.string(),
});

/** Firestore `aiProposals/{subjectKey}`: one field that AI fills in. */
export const AiProposalSchema = z.object({
  subjectKey: SubjectKeySchema,
  feature: AiFeatureSchema,
  generating: z
    .object({
      jobId: z.string(),
      startedAt: z.string(),
      /** `startedAt` + `timeoutMs` of the task + 60 s. Later the field shows an error and can be generated again. */
      expiresAt: z.string(),
      by: z.string(),
      instruction: z.string().max(500).nullable(),
      basedOn: z.number().int().nullable(),
    })
    .nullable(),
  /** The last generation failed. A new generation, a new version and an acceptance clear it. */
  error: z.object({ reason: AiErrorReasonSchema, at: z.string() }).nullable(),
  /** Ascending by `n`. */
  versions: z.array(AiProposalVersionSchema).max(10),
  accepted: z
    .object({
      n: z.number().int(),
      by: z.string(),
      at: z.string(),
      /** A person changed the text before accepting it. */
      edited: z.boolean(),
    })
    .nullable(),
  updatedAt: z.string(),
  /** `updatedAt` + 30 days, for the TTL policy of Firestore. */
  expireAt: z.date(),
});

/** Firestore `aiUsage/{id}`: one model call. Never the text of a prompt, an answer or an instruction. */
export const AiUsageSchema = z.object({
  at: z.string(),
  /** "2026-12" and "2026-12-14", Polish time, from the reservation and not from the end of the call. */
  month: z.string(),
  day: z.string(),
  /** A user id or "system". */
  actor: z.string(),
  feature: AiFeatureSchema,
  taskId: z.string(),
  promptVersion: z.number().int(),
  rulesVersion: RulesVersionUsedSchema,
  /** The model that answered, also a fallback one. */
  model: z.string(),
  generationId: z.string().nullable(),
  tokensIn: z.number().int(),
  tokensOut: z.number().int(),
  images: z.number().int(),
  costUsd: z.number(),
  costSource: z.enum(["GATEWAY", "ESTIMATE"]),
  outcome: z.enum(["OK", ...AiErrorReasonSchema.options]),
  durationMs: z.number().int(),
  /** `at` + 13 months, for the TTL policy of Firestore. */
  expireAt: z.date(),
});

// ---------- Rules of AI tasks (F12) ----------

/** Areas of "Ustawienia › Zasady AI", in the order of the page (F12 spec §4.2). */
export const AiRulesAreaSchema = z.enum([
  "parameters",
  "titles",
  "descriptions",
  "photos",
  "replies",
]);

/** The most characters of one field of the rules, and of "Co zmieniono?". */
export const AI_RULES_FIELD_MAX = 6000;
export const AI_RULES_NOTE_MAX = 200;

/**
 * Firestore `aiRules/{area}`: the current version of an area, and `aiRules/{area}/versions/{version}`: the same content,
 * written once and never changed (F12 spec §6.1, §6.2). No document is version 0, the defaults from code.
 */
export const AiRulesVersionSchema = z.object({
  area: AiRulesAreaSchema,
  version: z.number().int().positive(),
  /** Every field of the area at the time of the save, also unchanged ones and those taken from code. */
  fields: z.record(z.string(), z.string().max(AI_RULES_FIELD_MAX)),
  /** "Co zmieniono?" */
  note: z.string().max(AI_RULES_NOTE_MAX).nullable(),
  /** The restored version, 0 for the defaults from code. */
  restoredFrom: z.number().int().nonnegative().nullable(),
  /** Keys of the fields that differ from the previous version, for the history list. */
  changedFields: z.array(z.string()),
  /** A user id and the name from the profile. */
  updatedBy: z.string(),
  updatedByName: z.string(),
  updatedAt: z.string(),
});

export type ProposalFix = z.output<typeof ProposalFixSchema>;
export type AiFeature = z.output<typeof AiFeatureSchema>;
export type AiErrorReason = z.output<typeof AiErrorReasonSchema>;
export type AiProposalVersion = z.output<typeof AiProposalVersionSchema>;
export type AiProposal = z.output<typeof AiProposalSchema>;
export type AiUsage = z.output<typeof AiUsageSchema>;
export type AiRulesArea = z.output<typeof AiRulesAreaSchema>;
export type AiRulesVersion = z.output<typeof AiRulesVersionSchema>;
