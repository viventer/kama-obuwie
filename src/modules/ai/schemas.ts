import { z } from "zod";
import {
  AI_RULES_FIELD_MAX,
  AI_RULES_NOTE_MAX,
  type AiRulesArea,
  AiRulesAreaSchema,
  ProposalFixSchema,
} from "@/server/ai/schemas";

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

// ---------- "Ustawienia › Zasady AI" (F12) ----------

/**
 * "Zapisz": the whole area, every field shown on the page (a missing one is refused by `saveAiRules`). `baseVersion` is the version on the screen (0 = from code);
 * a newer one in the database is a conflict. An empty `note` means none.
 */
export const SaveAiRulesSchema = z.object({
  area: AiRulesAreaSchema,
  baseVersion: z.number().int().nonnegative(),
  // The limit of a field is checked by `saveAiRules`, which names the field. Only the whole size is capped here.
  fields: z
    .record(z.string().min(1).max(100), z.string())
    .refine((fields) => Object.keys(fields).length <= 20)
    .refine(
      (fields) =>
        Object.values(fields).reduce((sum, value) => sum + value.length, 0) <=
        20 * AI_RULES_FIELD_MAX,
    ),
  note: z.string().trim().max(AI_RULES_NOTE_MAX),
});

/** "Przywróć": saves the content of `version` (0 = the defaults from code) as a new version of the area. */
export const RestoreAiRulesSchema = z.object({
  area: AiRulesAreaSchema,
  baseVersion: z.number().int().nonnegative(),
  version: z.number().int().nonnegative(),
});

export type SaveAiRulesInput = z.output<typeof SaveAiRulesSchema>;
export type RestoreAiRulesInput = z.output<typeof RestoreAiRulesSchema>;

/** Who saved a version and when (ISO). The page writes "zmienił Jan Kowalski, 17 grudnia, 14:02". */
export type AiRulesAuthor = { name: string; at: string };

/** An area in the menu of the page: "Tytuły", "wersja 4" or "z kodu" (version 0). */
export type AiRulesAreaLink = {
  area: AiRulesArea;
  name: string;
  version: number;
};

export type AiRulesFieldView = {
  key: string;
  label: string;
  hint: string;
  /** The saved content, or the default when the field is not in the saved version. */
  value: string;
  default: string;
  /**
   * The area has a saved version without this field: code added it later ("Z kodu, jeszcze nie zapisane w panelu"). Always
   * false for version 0, where every field comes from code.
   */
  fromCode: boolean;
  /** Names of the tasks that use the field, for "Używa: …", e.g. ["Tytuły z AI"]. */
  users: string[];
};

/** The fixed part of one task, read-only. */
export type AiRulesFixedView = {
  /** "Tytuły z AI (F3.titles)" */
  name: string;
  /** The whole `system` of the task, with every field replaced by `‹zasady: Label›`. */
  text: string;
};

/** `getAiRulesPage`: one area of the page. */
export type AiRulesPageView = {
  /** Only areas with at least one task in the registry, in the order of the page. */
  areas: AiRulesAreaLink[];
  area: AiRulesArea;
  name: string;
  /** 0: no version saved in the panel ("Wersja z kodu (jeszcze nie zmieniana w panelu)"). */
  version: number;
  /** Null for version 0. */
  author: AiRulesAuthor | null;
  /** In the order of the fields in code. */
  fields: AiRulesFieldView[];
  /** One per task of the area, in the order of the registry. */
  fixed: AiRulesFixedView[];
};

/** One row of the history. Version 0 is "Wersja z kodu", always the last row. */
export type AiRulesVersionView = {
  version: number;
  /** Null for version 0. */
  author: AiRulesAuthor | null;
  note: string | null;
  /** Labels of the changed fields (the key of a field that is gone from code). */
  changed: string[];
  restoredFrom: number | null;
};

/** One field of a comparison: its content in the chosen version and in the current one. */
export type AiRulesCompareField = {
  key: string;
  label: string;
  /** A field the version lacks compares with its default from code. */
  chosen: string;
  current: string;
};

/** `getAiRulesHistory`: the history of an area and, when a version is asked for, its comparison with the current one. */
export type AiRulesHistoryView = {
  area: AiRulesArea;
  name: string;
  /** 0 when nothing was saved in the panel. */
  current: number;
  /** Newest first, ending with version 0. */
  versions: AiRulesVersionView[];
  /** Only the fields shown on the page today. Null without a chosen version. */
  compare: { version: number; fields: AiRulesCompareField[] } | null;
};
