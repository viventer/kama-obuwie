/**
 * The contract of the AI foundation (F0, docs/new-version/features/F0-fundament-ai/spec.md §5 and §7,
 * implementation.md §6). Types only: the panel imports this file with `import type`. Times are ISO strings, money is
 * in USD, unless a name says otherwise.
 */
import type { z } from "zod";
import type { AiModelKey } from "./models";
import type {
  AiErrorReason,
  AiFeature,
  AiRulesArea,
  ProposalFix,
} from "./schemas";

export type { AiRulesArea } from "./schemas";

// ---------- A task: what a feature writes ----------

/** The message for the model. Texts from the catalog, customers and answers go through `untrusted`. */
export type AiMessage = {
  prompt: string;
  /** Storage paths of input images. The worker reads the files and sends bytes, never an address. */
  images?: string[];
};

/** For `onResult`. `n` is the number of the saved version. */
export type AiTaskResult<T = unknown> =
  | { status: "OK"; n: number; output: T }
  | {
      status: "ERROR";
      reason: AiErrorReason;
      /**
       * The reason from `check`, else null. It can quote a conversation, so it goes only to `onResult`: never to a log,
       * `aiUsage` or `aiProposals`.
       */
      message: string | null;
    };

/** What a version holds: the answer of a text task, or the Storage path of the image. */
export type AiVersionContent = {
  output: unknown;
  imagePath: string | null;
  /** `getProposalVersion` always gives it: versions are numbered again after 30 days, and it tells them apart. */
  createdAt?: string;
};

/** "Popraw": the instruction and the version it is about. A previous image is one more input image. */
export type AiCorrection = { instruction: string; previous: AiVersionContent };

/** One field of the rules of an area, e.g. `titles` in "Tytuły" (F12 spec §4.2). */
export type AiRulesField = {
  /** The name on the page, e.g. "Opis sprzedażowy". */
  label: string;
  /** One sentence under the name: what the field is about and what the fixed rules already guard. */
  hint: string;
  /**
   * The `<NAME>_DEFAULT_RULES` constant: the content until the area is first saved in the panel, and the content of the
   * prompt tests. After the first save the panel decides in production.
   */
  default: string;
};

/**
 * The rules a task takes from "Ustawienia › Zasady AI" (F12 spec §7.1). A field used by several tasks of an area has the
 * same label, hint and default in each of them.
 */
export type AiTaskRules = {
  area: AiRulesArea;
  fields: Record<string, AiRulesField>;
};

type AiTaskBase<Input, Output> = {
  /** Unique, saved in the usage log, e.g. "F3.titles". */
  id: string;
  feature: AiFeature;
  /** Raised with every change of the prompt (`prompts.lock.json` checks it). */
  version: number;
  /** A key of `AI_MODELS`. */
  model: AiModelKey;
  /** True when the input holds personal data (F10). */
  zeroDataRetention: boolean;
  /** Text 60 s, image 3 min at most: one QStash message may work for 4 minutes. */
  timeoutMs: number;
  /** The fields of "Ustawienia › Zasady AI" the task uses. A task with them has a function `system`. */
  rules?: AiTaskRules;
  /**
   * The instructions in Polish, without data. A task without `rules` (e.g. the test task) has a constant text. A task
   * with `rules` gets the content of each field by its key and puts it under "Zasady sklepu:"; the fixed rules stay in
   * the function and are the same whatever the fields hold, also when they are empty.
   */
  system: string | ((rules: Record<string, string>) => string);
  /** Pure, because the tests compare its result with a saved text. The engine adds the correction itself. */
  build(input: Input): AiMessage;
  /**
   * After the version or the error is saved, e.g. F10 updates its thread. Not called for a late result that was dropped
   * nor when the worker died, so a feature must not wait for it. An error thrown here is only logged.
   */
  onResult?(subjectKey: string, result: AiTaskResult<Output>): Promise<void>;
};

export type AiTextTask<
  Input = unknown,
  Schema extends z.ZodType = z.ZodType,
> = AiTaskBase<Input, z.output<Schema>> & {
  kind: "text";
  maxOutputTokens: number;
  /**
   * Passed as `reasoning` of the AI SDK; omitted, the model thinks as long as its provider decides. A task whose rules the
   * code checks anyway (F3 titles) saves most of its time with "low".
   */
  reasoning?: "low" | "medium";
  /** A function, because F2 builds its schema from the Allegro lists of the category in the input. */
  output(input: Input): Schema;
  /** What the schema cannot say, e.g. the length of a title. Returns the reason to reject the result, or null. */
  check?(output: z.output<Schema>, input: Input): string | null;
};

/** `width x height` in pixels, both divisible by 16 (F5 spec §2). */
export type AiImageSize = `${number}x${number}`;

/**
 * One call makes one image. The result of the version is its file, and its `output` is what `record` returns: the data
 * the image was made from, so a page can show them again (F5 spec §5).
 */
export type AiImageTask<Input = unknown> = AiTaskBase<Input, unknown> & {
  kind: "image";
  size(input: Input): AiImageSize;
  /** Plain data only, it is saved in Firestore. */
  record(input: Input): unknown;
};

/**
 * `Input` waits for the worker in Redis as JSON, so it holds only plain data: no Date, undefined or class. Image bytes
 * never go there, only Storage paths.
 */
export type AiTask<Input = unknown, Schema extends z.ZodType = z.ZodType> =
  | AiTextTask<Input, Schema>
  | AiImageTask<Input>;

// ---------- Requesting a proposal ----------

/**
 * USER: the daily limit of the person, or the daily fuse of "System". COMPANY: the monthly budget; it wins when both are
 * used up. IMAGES: the threshold of image tasks within the monthly budget (F5); a text task never gets it.
 */
export type AiLimitScope = "USER" | "COMPANY" | "IMAGES";

/** Feature actions return it to the panel. A refusal by a limit is a result and not an error. */
export type RequestProposalResult =
  | { status: "GENERATING"; jobId: string }
  | { status: "LIMIT"; scope: AiLimitScope; resetsAt: string };

/** The place of a call in the budget, taken before the model is called. Day and month are in Polish time. */
export type AiReservation = {
  jobId: string;
  /** A user id or "system". */
  actorId: string;
  day: string;
  month: string;
  /** The highest possible cost, in micro-dollars (integers). */
  amountMicroUsd: number;
  /** Milliseconds since the epoch: 5 minutes after the time limit of the task. */
  expiresAt: number;
};

/** Redis `ai:job:{jobId}`. The worker takes it with GETDEL, so a second delivery finds nothing. */
export type AiJob = {
  jobId: string;
  taskId: string;
  subjectKey: string;
  input: unknown;
  fix: ProposalFix | null;
  reservation: AiReservation;
};

// ---------- Reading the state ----------

/** Who did something. `id` is the users document id, or "system" with the name "System". */
export type AiPerson = { id: string; name: string };

/**
 * Spec §4. The limits are not a state of the field: they come in `AiLimits`. A generation past `expiresAt` is ERROR.
 * PROPOSAL and ACCEPTED are about the version `current`; the hook works them out again for the version it shows.
 */
export type AiProposalState =
  | "NONE"
  | "GENERATING"
  | "FIXING" // generating with an instruction
  | "PROPOSAL"
  | "ACCEPTED"
  | "ERROR";

export type AiVersionView = {
  n: number;
  /** The feature parses it with the schema of its task. For images: what `record` returned, null before F5. */
  output: unknown;
  /** A signed address that stays the same between reads, so a poll does not load the image again. */
  imageUrl: string | null;
  instruction: string | null;
  by: AiPerson;
  createdAt: string;
};

export type AiProposalView = {
  subjectKey: string;
  state: AiProposalState;
  /** Ascending by `n`. Stay available while a new one is generated and after an error. */
  versions: AiVersionView[];
  /** The version to show first: the accepted one when nothing newer was generated since, else the newest. */
  current: number | null;
  accepted: { n: number; by: AiPerson; at: string; edited: boolean } | null;
  /** The instruction being carried out, only in FIXING. */
  instruction: string | null;
};

export type AiLimits = {
  user: "OK" | "LIMIT";
  company: "OK" | "LIMIT";
  /** Only from 80% of the budget, else null. */
  remainingUsd: number | null;
  /**
   * Image tasks: the whole spending of the month has reached `AI_LIMITS.imagesMonthUsd` (F5). The server always sends
   * both fields; they are optional only for the empty limits that text fields build in the browser (absent = OK).
   */
  images?: "OK" | "LIMIT";
  /** What is left for images, only from 80% of their threshold, else null. */
  imagesRemainingUsd?: number | null;
  /** Midnight, and the first day of the next month, in Polish time. IMAGES starts again with the company budget. */
  resetsAt: { user: string; company: string };
};

/** `GET /api/ai/proposals` and `getProposals`. One view for every asked key, in the same order. */
export type AiProposalsResponse = {
  proposals: AiProposalView[];
  limits: AiLimits;
};
