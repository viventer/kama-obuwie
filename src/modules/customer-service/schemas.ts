import { z } from "zod";
import { ProposalFixSchema, SubjectKeySchema } from "@/server/ai/schemas";
import { variantTextProblem } from "./templateFields";

/** Amounts are in grosze, times are ISO strings in UTC, days are `YYYY-MM-DD` in Polish time. */

export const CUSTOMER_THREADS_COLLECTION = "customerThreads";
export const REPLY_TEMPLATES_COLLECTION = "replyTemplates";
export const REPLY_LOG_COLLECTION = "replyLog";

/** The longest message. `/messaging` takes no more; `/sale/issues` would take 20 000, the panel keeps one limit. */
export const MESSAGE_MAX = 2000;
export const NOTE_MAX = 500;
export const ATTACHMENT_MAX_BYTES = 2 * 1024 * 1024;
/** What both Allegro APIs accept from the list of spec §3.3 (images and PDF). */
export const ATTACHMENT_MIME_TYPES = [
  "image/jpeg",
  "image/png",
  "image/gif",
  "image/bmp",
  "image/tiff",
  "application/pdf",
] as const;

// ---------- Threads ----------

/** MESSAGING: `/messaging`. ISSUES: `/sale/issues`, claims and discussions opened before 2026-10-28. */
export const ThreadSourceSchema = z.enum(["MESSAGING", "ISSUES"]);
export type ThreadSource = z.infer<typeof ThreadSourceSchema>;

export const ThreadTabSchema = z.enum(["MESSAGES", "DISPUTES", "CLAIMS"]);
export type ThreadTab = z.infer<typeof ThreadTabSchema>;

/** Our state, separate from the status in Allegro (spec §3.4). */
export const ThreadStateSchema = z.enum([
  "TO_REPLY",
  "REMINDER",
  "RESOLVED",
  "NO_REPLY_NEEDED",
  "CLOSED",
]);
export type ThreadState = z.infer<typeof ThreadStateSchema>;

export const ThreadProposalStatusSchema = z.enum([
  "GENERATING",
  "QUESTIONS",
  "VARIANT_CHOICE",
  "READY",
  "ERROR",
  "LIMIT",
]);
export type ThreadProposalStatus = z.infer<typeof ThreadProposalStatusSchema>;

/** DATA: a rule in code chose the variant. HUMAN: the administrator did. Never the model. */
export const VariantSourceSchema = z.enum(["DATA", "HUMAN"]);
export type VariantSource = z.infer<typeof VariantSourceSchema>;

/** Document id of `customerThreads`: `msg_{id}` or `issue_{id}`, made by `threadIdOf`. */
export const ThreadIdSchema = z
  .string()
  .regex(/^(msg|issue)_[A-Za-z0-9_-]{1,150}$/);

const DaySchema = z.iso.date();
const NoteTextSchema = z.string().trim().min(1).max(NOTE_MAX);
const GroszeSchema = z.number().int().positive();

/** Only acceptances: a claim is rejected in Allegro (spec §1). */
export const ClaimResolutionSchema = z.enum([
  "REFUND",
  "EXCHANGE",
  "PARTIAL_REFUND",
]);
export type ClaimResolution = z.infer<typeof ClaimResolutionSchema>;

/** The values are the message types of Allegro. */
export const ReturnMethodSchema = z.enum([
  "RETURN_NOT_REQUIRED",
  "RETURN_ALLEGRO_FREE_RETURN",
  "RETURN_REQUIRED_SELLER_LABEL",
  "RETURN_REQUIRED_CUSTOM",
]);
export type ReturnMethod = z.infer<typeof ReturnMethodSchema>;

export const ThreadAnswerSchema = z.object({
  question: z.string().min(1).max(300),
  answer: z.string().trim().min(1).max(500),
});
export type ThreadAnswer = z.infer<typeof ThreadAnswerSchema>;

/**
 * Firestore `customerThreads/{msg|issue}_{id}` (spec §5). Never holds the text of a conversation or of a proposal (K21):
 * the conversation is read from Allegro, the proposals are in `aiProposals`.
 */
export const CustomerThreadSchema = z.object({
  source: ThreadSourceSchema,
  allegroId: z.string(),
  tab: ThreadTabSchema,
  buyerLogin: z.string(),
  allegroOrderId: z.string().nullable(),
  allegroOfferId: z.string().nullable(),
  /** subType, reason.type or the subject of a message. */
  reason: z.string().nullable(),
  /** OPEN, CLOSED, CLAIM_SUBMITTED… as Allegro gives it, so a new value does not stop the run. */
  allegroStatus: z.string(),
  decisionDueDate: z.string().nullable(),
  /** In a claim the day it was filed (`openedDate`). */
  firstBuyerMessageAt: z.string(),
  /**
   * The last message of the buyer or ours: an entry of a chatbot, the system or an adviser after it changes nothing here,
   * so it neither hides a question of the buyer nor ends its proposal. OTHER only when neither side has written.
   */
  lastMessageAt: z.string(),
  lastMessageId: z.string(),
  lastMessageFrom: z.enum(["BUYER", "SELLER", "OTHER"]),
  isFreeReturnAvailable: z.boolean().nullable(),
  state: ThreadStateSchema,
  /** 7:00 of the chosen day, Polish time. */
  reminderAt: z.string().nullable(),
  note: z
    .object({
      text: z.string().max(NOTE_MAX),
      /** A user id. */
      by: z.string(),
      at: z.string(),
    })
    .nullable(),
  /** Only what the list needs. Null again after a new message of the buyer. */
  proposal: z
    .object({
      subjectKey: SubjectKeySchema,
      forMessageId: z.string(),
      status: ThreadProposalStatusSchema,
      /** Since when it has this status. */
      since: z.string(),
      /** Null with READY: "Bez szablonu". */
      templateId: z.string().nullable(),
      variantId: z.string().nullable(),
      variantSource: VariantSourceSchema.nullable(),
    })
    .nullable(),
  /** The answers of the administrator to the questions of AI, until the next message of the buyer. */
  answers: z
    .object({
      forMessageId: z.string(),
      items: z.array(ThreadAnswerSchema).min(1).max(4),
      by: z.string(),
      at: z.string(),
    })
    .nullable(),
  /**
   * What was chosen in "Uznaj reklamację", saved once the message got through: for every acceptance and every request for
   * a return sent from the panel. Without a return the decision is a second call, so RETURN_NOT_REQUIRED without
   * `decidedAt` is "Dokończ". The decision after a return keeps `returnMethod` and `messageId` of the request.
   * Null: nothing was sent from the panel, e.g. the claim was decided in Sales Center.
   */
  claimProgress: z
    .object({
      resolution: ClaimResolutionSchema,
      /** Only for PARTIAL_REFUND. */
      partialAmount: GroszeSchema.nullable(),
      /**
       * Null: the return was asked for in Sales Center and only the decision went from the panel, so the method is not
       * known (owner, 2026-12-22). Never "Dokończ".
       */
      returnMethod: ReturnMethodSchema.nullable(),
      /** Our message in Allegro: "Dokończ" sends the decision with its text. Null: unknown. */
      messageId: z.string().nullable(),
      /** When Allegro took the decision. */
      decidedAt: z.string().nullable(),
    })
    .nullable(),
  /**
   * Whether we have ever answered, from the panel or from Sales Center: the 24 hours of a discussion count only while it
   * is false. Set by our sending and by the sync: in `/sale/issues` from `chat.lastMessage.status` (NEW: never), in
   * `/messaging` from the messages.
   */
  hasOurReply: z.boolean(),
  updatedAt: z.string(),
});
export type CustomerThread = z.infer<typeof CustomerThreadSchema>;

// ---------- Claims ----------

/** C: a defect. D: "Jak zwrot w 30 dni". */
export const ClaimTemplateSchema = z.enum(["C", "D"]);
export type ClaimTemplate = z.infer<typeof ClaimTemplateSchema>;

/** What is chosen in "Uznaj reklamację". The message is prepared for exactly these choices. */
export const ClaimChoicesSchema = z
  .object({
    resolution: ClaimResolutionSchema,
    /** Only for PARTIAL_REFUND. The service checks it against the value of the claimed pieces (K12). */
    partialAmount: GroszeSchema.nullable(),
    /** Null: the return was asked for earlier, so now only the decision goes out. Always with template C. */
    returnMethod: ReturnMethodSchema.nullable(),
    template: ClaimTemplateSchema,
  })
  .refine(
    ({ resolution, partialAmount }) =>
      (resolution === "PARTIAL_REFUND") === (partialAmount !== null),
  )
  .refine(
    ({ template, resolution, returnMethod }) =>
      template === "C" ||
      (resolution === "REFUND" &&
        returnMethod !== null &&
        returnMethod !== "RETURN_NOT_REQUIRED"),
  );
export type ClaimChoices = z.infer<typeof ClaimChoicesSchema>;

// ---------- Templates ----------

/**
 * What the message of a claim is about. NO_RETURN: accepted, the shoes stay with the buyer. RETURN_REQUEST: only the
 * request to send them back. AFTER_RETURN: the decision once they came. Made from the choices by `claimStageOf`.
 */
export const ClaimStageSchema = z.enum([
  "NO_RETURN",
  "RETURN_REQUEST",
  "AFTER_RETURN",
]);
export type ClaimStage = z.infer<typeof ClaimStageSchema>;

export const claimStageOf = ({
  returnMethod,
}: Pick<ClaimChoices, "returnMethod">): ClaimStage =>
  returnMethod === null
    ? "AFTER_RETURN"
    : returnMethod === "RETURN_NOT_REQUIRED"
      ? "NO_RETURN"
      : "RETURN_REQUEST";

/**
 * The rules that choose a variant from data. The names are shown in "Kto wybiera"; the rules are in variant-rules.ts.
 * The refund rules read only `refundState` and `refunds[].sizes` of the order, never the texts for the page:
 * CANCELLED_ITEM_REFUNDED is a refund that covers the missing size. None of them passes with `refundState` null.
 */
export const VARIANT_RULES = {
  FULL_REFUND: "pełny zwrot w Allegro dla zamówienia",
  NO_REFUND: "brak zwrotu w Allegro dla zamówienia",
  PARTIAL_REFUND: "zwrot części zamówienia w Allegro",
  CANCELLED_ITEM_REFUNDED: "pozycja anulowana i zwrot za nią",
  SIZE_IN_STOCK: "stan rozmiaru w ofercie > 0",
  SIZE_OUT_OF_STOCK: "stan rozmiaru w ofercie = 0",
  TARGET_SIZE_IN_STOCK: "stan rozmiaru docelowego > 0",
  TARGET_SIZE_OUT_OF_STOCK: "stan rozmiaru docelowego = 0",
} as const;
export type VariantRule = keyof typeof VARIANT_RULES;
const VariantRuleSchema = z.enum(
  Object.keys(VARIANT_RULES) as [VariantRule, ...VariantRule[]],
);

const TemplateItemIdSchema = z.string().regex(/^[A-Za-z0-9-]{1,40}$/);

export const ReplyVariantSchema = z
  .object({
    /** Shown on the page: "A1", "E2". */
    id: TemplateItemIdSchema,
    name: z.string().trim().min(1).max(100),
    text: z.string().max(MESSAGE_MAX),
    selection: VariantSourceSchema,
    /** Stays after a switch to HUMAN, so the editor can switch back. Null: only a person can choose the variant. */
    rule: VariantRuleSchema.nullable(),
    /**
     * Templates C and D: the choices in "Uznaj reklamację" that mean this variant. `resolution` null: every solution, as
     * in a request for a return, which promises only a decision after the inspection.
     */
    claim: z
      .object({
        resolution: ClaimResolutionSchema.nullable(),
        stage: ClaimStageSchema,
      })
      .nullable(),
    /** The statistics of the variant count from here. `updatedBy` is a user id. */
    updatedBy: z.string(),
    updatedAt: z.string(),
  })
  .refine(({ selection, rule }) => selection === "HUMAN" || rule !== null);
export type ReplyVariant = z.infer<typeof ReplyVariantSchema>;

/** Firestore `replyTemplates/{id}`. The id is the letter shown on the page. */
export const ReplyTemplateSchema = z
  .object({
    name: z.string().trim().min(1).max(100),
    tabs: z.array(ThreadTabSchema).min(1),
    /** When to use it, for AI and on the page. */
    description: z.string().trim().min(1).max(500),
    variants: z.array(ReplyVariantSchema).min(1),
    updatedBy: z.string(),
    updatedAt: z.string(),
  })
  .superRefine(({ tabs, variants }, context) => {
    for (const [index, { text }] of variants.entries()) {
      const problem = variantTextProblem(text, tabs);
      if (problem)
        context.addIssue({
          code: "custom",
          message: problem,
          path: ["variants", index, "text"],
        });
    }
  });
export type ReplyTemplate = z.infer<typeof ReplyTemplateSchema>;
export type ReplyTemplateWithId = ReplyTemplate & { id: string };

/** UNCHANGED: the proposal as it was. EDITED: changed first. MANUAL: written without a proposal. */
export const ReplyResultSchema = z.enum(["UNCHANGED", "EDITED", "MANUAL"]);
export type ReplyResult = z.infer<typeof ReplyResultSchema>;

/** Firestore `replyLog/{id}`, one sent message. No login and no text (K14). */
export const ReplyLogEntrySchema = z.object({
  at: z.string(),
  templateId: z.string().nullable(),
  variantId: z.string().nullable(),
  result: ReplyResultSchema,
  tab: ThreadTabSchema,
  /** A user id. */
  by: z.string(),
});
export type ReplyLogEntry = z.infer<typeof ReplyLogEntrySchema>;

// ---------- Answers of AI ----------

/**
 * What the model returns in `F10.reply`, and what `output` of a version holds. `note` is one sentence for the
 * administrator: why it asks, or what the text is based on. It never goes to the buyer. A plain union inside an object,
 * because the models take no union at the top of a schema.
 */
export const ReplyOutputSchema = z.object({
  answer: z.union([
    z.object({
      kind: z.literal("REPLY"),
      /** Both null: "Bez szablonu". */
      templateId: z.string().nullable(),
      variantId: z.string().nullable(),
      /** The size read from the message of the buyer, in an exchange the new one. */
      size: z.string().nullable(),
      text: z.string(),
      note: z.string(),
    }),
    z.object({
      kind: z.literal("QUESTIONS"),
      /** `example` is the placeholder "np. …". */
      questions: z
        .array(z.object({ question: z.string(), example: z.string() }))
        .min(1)
        .max(4),
      note: z.string(),
    }),
    z.object({
      kind: z.literal("VARIANT_CHOICE"),
      templateId: z.string(),
      note: z.string(),
    }),
  ]),
});
export type ReplyOutput = z.infer<typeof ReplyOutputSchema>;

/** What the model returns in `F10.claim`. */
export const ClaimOutputSchema = z.object({ text: z.string() });
export type ClaimOutput = z.infer<typeof ClaimOutputSchema>;

// ---------- The page ----------

/** "W toku", "Zakończone", "Wszystkie". The last two reach 90 days back. */
export const ListFilterSchema = z.enum(["open", "closed", "all"]);
export type ListFilter = z.infer<typeof ListFilterSchema>;

/** Only claims: "Data złożenia, od najnowszych" and "Najbliższy termin". */
export const ClaimSortSchema = z.enum(["filed", "due"]);
export type ClaimSort = z.infer<typeof ClaimSortSchema>;

/** The address of a tab: `/admin-panel/customer-service/{messages|disputes|claims}`. */
export const TAB_PATHS = {
  messages: "MESSAGES",
  disputes: "DISPUTES",
  claims: "CLAIMS",
} as const satisfies Record<string, ThreadTab>;
export const TabPathSchema = z.enum(["messages", "disputes", "claims"]);

/** The query of the address. A wrong value counts as no value, so an old link still opens the page. */
export const PageQuerySchema = z.object({
  /** The open thread. Without it the first one of the list. */
  thread: ThreadIdSchema.optional().catch(undefined),
  filter: ListFilterSchema.catch("open"),
  /** A login or an order number. Not empty: searches all threads of the tab from 90 days and the filter is off. */
  q: z.string().trim().max(100).catch(""),
  sort: ClaimSortSchema.catch("filed"),
});
export type PageQuery = z.infer<typeof PageQuerySchema>;

// ---------- Inputs of the actions ----------

const ThreadInput = z.object({ threadId: ThreadIdSchema });
export const ThreadInputSchema = ThreadInput;

const MessageTextSchema = z.string().trim().min(1).max(MESSAGE_MAX);

/** Sent as a `File`, never as base64 (docs/NOTES.md). */
const AttachmentSchema = z
  .file()
  .min(1)
  .max(ATTACHMENT_MAX_BYTES)
  .mime([...ATTACHMENT_MIME_TYPES]);

/** The version that was in the field, for `markProposalAccepted` and the statistics. Null: written without AI. */
const SentProposalSchema = z
  .object({
    subjectKey: SubjectKeySchema,
    n: z.number().int().positive(),
    edited: z.boolean(),
  })
  .nullable();
export type SentProposal = z.infer<typeof SentProposalSchema>;

/**
 * The newest message the administrator has seen, from anybody. The server reads what came later: our own message with
 * the same text means that an earlier try did arrive, a message of the buyer stops the sending. "Wyślij mimo to" sends
 * the id of that new message.
 */
const LastSeenMessageSchema = z.string().min(1);

export const SendMessageSchema = ThreadInput.extend({
  /** END_REQUEST: "Poproś o zakończenie", only older discussions. */
  kind: z.enum(["REPLY", "END_REQUEST"]),
  text: MessageTextSchema,
  attachments: z.array(AttachmentSchema).max(10),
  proposal: SentProposalSchema,
  lastSeenMessageId: LastSeenMessageSchema,
});
export type SendMessage = z.infer<typeof SendMessageSchema>;

/** The note of the thread is replaced; null removes it. */
const NoteSchema = NoteTextSchema.nullable();
export const ResolveThreadSchema = ThreadInput.extend({
  /** Absent: the note stays as it is ("Rozwiązane" in the header has no field). */
  note: NoteSchema.optional(),
});
export type ResolveThread = z.infer<typeof ResolveThreadSchema>;

export const SetReminderSchema = ThreadInput.extend({
  /** From tomorrow on, also a weekend, also after the due date of the decision. Comes back at 7:00. */
  day: DaySchema,
  note: NoteSchema,
});
export type SetReminder = z.infer<typeof SetReminderSchema>;

export const SaveNoteSchema = ThreadInput.extend({ note: NoteSchema });
export type SaveNote = z.infer<typeof SaveNoteSchema>;

/**
 * "Uznaj reklamację". Without a return: the message "no return needed" and the decision. With a return: only the request,
 * the decision comes after the shoes do, with `returnMethod: null`.
 */
export const AcceptClaimSchema = ThreadInput.extend({
  choices: ClaimChoicesSchema,
  text: MessageTextSchema,
  /** The PDF of RETURN_REQUIRED_SELLER_LABEL, else null. */
  label: AttachmentSchema.mime(["application/pdf"]).nullable(),
  proposal: SentProposalSchema,
  lastSeenMessageId: LastSeenMessageSchema,
}).refine(
  ({ choices, label }) =>
    (choices.returnMethod === "RETURN_REQUIRED_SELLER_LABEL") ===
    (label !== null),
);
export type AcceptClaim = z.infer<typeof AcceptClaimSchema>;

export const ReadAttachmentSchema = ThreadInput.extend({
  attachmentId: z.string().regex(/^[A-Za-z0-9_-]{1,100}$/),
});
export type ReadAttachment = z.infer<typeof ReadAttachmentSchema>;

/**
 * `fix` is "Popraw". `currentText` is the text in the field when a person changed it, so the correction starts from it;
 * null: the text of the version.
 */
const GenerationSchema = z.object({
  fix: ProposalFixSchema.optional(),
  currentText: MessageTextSchema.nullable(),
});
export type Generation = z.infer<typeof GenerationSchema>;

export const RequestReplySchema = ThreadInput.extend(GenerationSchema.shape);
export const ChooseVariantSchema = ThreadInput.extend({
  variantId: TemplateItemIdSchema,
});
export const AnswerQuestionsSchema = ThreadInput.extend({
  answers: z.array(ThreadAnswerSchema).min(1).max(4),
});
export const RequestClaimMessageSchema = ThreadInput.extend({
  choices: ClaimChoicesSchema,
  ...GenerationSchema.shape,
});

/** The editor of a variant. A rule cannot be written in the panel, only switched off and on. */
export const SaveVariantSchema = z.object({
  templateId: TemplateItemIdSchema,
  variantId: TemplateItemIdSchema,
  name: z.string().trim().min(1).max(100),
  /** The service refuses an empty text and unknown fields with the message of `variantTextProblem`. */
  text: z.string().max(MESSAGE_MAX),
  selection: VariantSourceSchema,
});
export type SaveVariant = z.infer<typeof SaveVariantSchema>;
