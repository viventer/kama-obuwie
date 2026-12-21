import "server-only";

import { z } from "zod";
import { allegroRequest, allegroRequestFile } from "./client";
import {
  BETA_HEADERS,
  knownOutcome,
  readAllegro,
  readable,
} from "./customer-service";

// Claims, and discussions opened before 2026-10-28 (`/sale/issues`). Newer purchase problems are in messaging.ts. What was
// checked on the sandbox and what comes from the documentation:
// docs/new-version/features/F10-wiadomosci-allegro/tech-notes.md. Enums are read as text, because the API is a beta and
// one unknown value must not stop a whole run. The values in the comments are those of swagger.yaml of 2026-12-19.

const READ_TIMEOUT_MS = 30_000;
const WRITE_TIMEOUT_MS = 30_000;
/** The highest `limit` of both lists. */
export const ISSUES_PAGE_LIMIT = 100;

const MoneySchema = z.object({ amount: z.string(), currency: z.string() });

const AttachmentSchema = z.object({
  fileName: z.string().nullish(),
  /** `…/sale/issues/attachments/{id}` on the API, so it needs our token. Read it with `fetchIssueAttachment`. */
  url: z.string().nullish(),
});

const AuthorSchema = z.object({
  /** BUYER, SELLER, ADMIN, SYSTEM, FULFILLMENT */
  role: z.string(),
  login: z.string().nullish(),
});

const IssueSchema = z.object({
  id: z.string(),
  /** DISPUTE, CLAIM */
  type: z.string(),
  referenceNumber: z.string().nullish(),
  /** Only claims. Without a decision by then the claim is accepted. */
  decisionDueDate: z.string().nullish(),
  /** The last time it was opened or reopened. */
  openedDate: z.string(),
  /** e.g. DEFECT_FOUND_DURING_USE, or a text in the language of the request. */
  subject: z.string().nullish(),
  buyer: z.object({ login: z.string() }),
  checkoutForm: z.object({ id: z.string() }).nullish(),
  currentState: z.object({
    /**
     * DISPUTE_ONGOING, DISPUTE_UNRESOLVED, DISPUTE_CLOSED, CLAIM_SUBMITTED, CLAIM_ACCEPTED, CLAIM_REJECTED. Only
     * CLAIM_SUBMITTED waits for a decision.
     */
    status: z.string(),
    /** What we asked for in the claim. Null: we have not said it yet. */
    returnRequired: z.boolean().nullish(),
    isFreeReturnAvailable: z.boolean().nullish(),
    /** False: no more messages can be sent. */
    chatActive: z.boolean().nullish(),
  }),
  chat: z
    .object({
      lastMessage: z
        .object({
          /** NEW, SELLER_REPLIED, BUYER_REPLIED, ALLEGRO_ADVISOR_REPLIED. NEW: we have never answered. */
          status: z.string().nullish(),
          createdAt: z.string().nullish(),
        })
        .nullish(),
      messagesCount: z.number().nullish(),
      /** Whether the chat repeats it is not documented: compare the id. */
      initialMessage: z
        .object({
          id: z.string().nullish(),
          text: z.string().nullish(),
          createdAt: z.string().nullish(),
          author: AuthorSchema.nullish(),
          attachments: z.array(AttachmentSchema).nullish(),
        })
        .nullish(),
    })
    .nullish(),
  expectations: z
    .array(
      z.object({
        /** REPAIR, EXCHANGE, REFUND, PARTIAL_REFUND */
        name: z.string().nullish(),
        refund: MoneySchema.nullish(),
      }),
    )
    .nullish(),
  description: z.string().nullish(),
  /** Both can be missing or null. */
  offer: z
    .object({
      id: z.string().nullish(),
      /** How many pieces the claim is about, not how many were bought. */
      quantity: z.number().nullish(),
    })
    .nullish(),
  reason: z
    .object({ type: z.string().nullish(), description: z.string().nullish() })
    .nullish(),
  /** WARRANTY, COMPLAINT */
  right: z.string().nullish(),
  /** Files of the issue itself, besides those of the messages. */
  attachments: z.array(AttachmentSchema).nullish(),
});
export type AllegroIssue = z.output<typeof IssueSchema>;

const IssueMessageSchema = z.object({
  id: z.string(),
  text: z.string().nullish(),
  createdAt: z.string(),
  author: AuthorSchema,
  attachments: z.array(AttachmentSchema).nullish(),
});
export type AllegroIssueMessage = z.output<typeof IssueMessageSchema>;

/** One page, the last opened first. `unreadable`: entries that did not fit the schema, for the caller to report. */
export async function fetchIssues(request: {
  offset: number;
  /** All statuses when omitted. */
  statuses?: readonly string[];
}): Promise<{ items: AllegroIssue[]; unreadable: number; isLast: boolean }> {
  const { issues } = await readAllegro(
    z.object({ issues: z.array(z.unknown()) }),
    {
      path: "/sale/issues",
      query: {
        limit: ISSUES_PAGE_LIMIT,
        offset: request.offset,
        status: request.statuses,
      },
      headers: BETA_HEADERS,
      errorMessage: "Błąd podczas pobierania dyskusji i reklamacji",
      timeoutMs: READ_TIMEOUT_MS,
    },
  );
  return {
    ...readable(IssueSchema, issues),
    isLast: issues.length < ISSUES_PAGE_LIMIT,
  };
}

/** AllegroError with status 404 when there is no such issue. */
export async function fetchIssue(issueId: string): Promise<AllegroIssue> {
  return readAllegro(IssueSchema, {
    path: issuePath(issueId),
    headers: BETA_HEADERS,
    errorMessage: "Błąd podczas pobierania sprawy",
    timeoutMs: READ_TIMEOUT_MS,
  });
}

/** One page of the conversation. The order is not documented, so sort by `createdAt`. */
export async function fetchIssueChat(
  issueId: string,
  offset = 0,
): Promise<{
  items: AllegroIssueMessage[];
  unreadable: number;
  isLast: boolean;
}> {
  const { chat } = await readAllegro(z.object({ chat: z.array(z.unknown()) }), {
    path: `${issuePath(issueId)}/chat`,
    query: { limit: ISSUES_PAGE_LIMIT, offset },
    headers: BETA_HEADERS,
    errorMessage: "Błąd podczas pobierania rozmowy",
    timeoutMs: READ_TIMEOUT_MS,
  });
  return {
    ...readable(IssueMessageSchema, chat),
    isLast: chat.length < ISSUES_PAGE_LIMIT,
  };
}

/** END_REQUEST is only for discussions, the RETURN types only for claims. */
export type IssueMessageType =
  | "REGULAR"
  | "END_REQUEST"
  | "RETURN_NOT_REQUIRED"
  | "RETURN_ALLEGRO_FREE_RETURN"
  | "RETURN_REQUIRED_SELLER_LABEL"
  | "RETURN_REQUIRED_CUSTOM";

/**
 * Sends a message and returns its id. `text` is required for every type. Status 0 or 5xx of the `AllegroError` means that
 * the outcome is unknown: read the conversation before another try. 409: the state of the issue takes no messages.
 */
export async function sendIssueMessage(
  issueId: string,
  message: { type: IssueMessageType; text: string; attachmentIds: string[] },
): Promise<string> {
  return knownOutcome(
    "Błąd podczas wysyłania wiadomości",
    async (errorMessage) =>
      z.object({ id: z.string() }).parse(
        await allegroRequest<unknown>({
          method: "POST",
          path: `${issuePath(issueId)}/message`,
          body: {
            type: message.type,
            text: message.text,
            attachments: message.attachmentIds.map((id) => ({ id })),
          },
          headers: BETA_HEADERS,
          errorMessage,
          timeoutMs: WRITE_TIMEOUT_MS,
        }),
      ).id,
  );
}

export type ClaimAcceptance = { message: string } & (
  | { status: "ACCEPTED_REFUND" | "ACCEPTED_EXCHANGE" }
  | {
      status: "ACCEPTED_PARTIAL_REFUND";
      /** `amount` with a dot, e.g. "50.00". */
      partialRefund: z.output<typeof MoneySchema>;
    }
);

/**
 * Accepts a claim. It cannot be undone, and it sends no money. Status 0 or 5xx of the `AllegroError` means that the
 * outcome is unknown: read the issue, and a status other than CLAIM_SUBMITTED means that the decision is made.
 */
export async function acceptIssueClaim(
  issueId: string,
  acceptance: ClaimAcceptance,
): Promise<void> {
  await knownOutcome("Błąd podczas uznawania reklamacji", (errorMessage) =>
    allegroRequest<unknown>({
      method: "POST",
      path: `${issuePath(issueId)}/status`,
      body: acceptance,
      headers: BETA_HEADERS,
      errorMessage,
      timeoutMs: WRITE_TIMEOUT_MS,
    }),
  );
}

/** Declares and uploads a file of at most 2 MiB. The id goes to `sendIssueMessage`. */
export async function uploadIssueAttachment(file: {
  name: string;
  mimeType: string;
  content: Uint8Array;
}): Promise<string> {
  const errorMessage = "Błąd podczas wysyłania załącznika";
  const { id } = await readAllegro(z.object({ id: z.string() }), {
    method: "POST",
    path: "/sale/issues/attachments",
    body: { fileName: file.name, size: file.content.byteLength },
    headers: BETA_HEADERS,
    errorMessage,
    timeoutMs: WRITE_TIMEOUT_MS,
  });
  await allegroRequest<unknown>({
    method: "PUT",
    path: attachmentPath(id),
    body: file.content,
    headers: { ...BETA_HEADERS, "Content-Type": file.mimeType },
    errorMessage,
    timeoutMs: WRITE_TIMEOUT_MS,
  });
  return id;
}

/** The id from the `url` of an attachment. Only the id is used, so our token never goes to another address. */
export const issueAttachmentId = (url: string): string | null =>
  /\/sale\/issues\/attachments\/([A-Za-z0-9_-]+)$/.exec(url)?.[1] ?? null;

export async function fetchIssueAttachment(id: string): Promise<Buffer> {
  return allegroRequestFile({
    path: attachmentPath(id),
    headers: { Accept: "*/*" },
    errorMessage: "Błąd podczas pobierania załącznika",
    timeoutMs: READ_TIMEOUT_MS,
  });
}

const issuePath = (issueId: string) =>
  `/sale/issues/${encodeURIComponent(issueId)}`;
const attachmentPath = (id: string) =>
  `/sale/issues/attachments/${encodeURIComponent(id)}`;
