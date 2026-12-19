import "server-only";

import { z } from "zod";
import { allegroRequest, allegroRequestFile } from "./client";
import { BETA_HEADERS, knownOutcome, readable } from "./customer-service";

// The message center: questions before and after a purchase (COMMON) and the new purchase problems
// (POST_PURCHASE_ISSUE). What was checked on the sandbox and what comes from the documentation:
// docs/new-version/features/F10-wiadomosci-allegro/tech-notes.md. Enums are read as text, because the API is a beta and
// one unknown value must not stop a whole run. The values in the comments are those of swagger.yaml of 2026-12-19.

const READ_TIMEOUT_MS = 30_000;
/** A longer wait would keep the administrator in front of "Wysyłanie…". */
const WRITE_TIMEOUT_MS = 30_000;
/** The highest `limit` of both lists. */
const PAGE_LIMIT = 20;

const PersonSchema = z.object({
  /** BUYER, SELLER, USER. USER does not say which side it is: compare the login with ours. */
  role: z.string(),
  login: z.string().nullish(),
});

const MessageThreadSchema = z.object({
  id: z.string(),
  /** COMMON, POST_PURCHASE_ISSUE */
  type: z.string(),
  /** Only for POST_PURCHASE_ISSUE, e.g. NO_REFUND. */
  subType: z.string().nullish(),
  /** OPEN, CLOSED. A closed thread takes no new messages. */
  status: z.string(),
  read: z.boolean().nullish(),
  createdAt: z.string().nullish(),
  lastMessageDateTime: z.string().nullish(),
  participants: z.array(PersonSchema).nullish(),
  orders: z
    .array(
      z.object({
        id: z.string(),
        offers: z.array(z.object({ id: z.string() })).nullish(),
      }),
    )
    .nullish(),
});
export type AllegroMessageThread = z.output<typeof MessageThreadSchema>;

const MessageSchema = z.object({
  id: z.string(),
  /** VERIFYING, BLOCKED, DELIVERED, INTERACTING, DISMISSED */
  status: z.string().nullish(),
  /** ASK_QUESTION, MAIL, MESSAGE_CENTER */
  type: z.string().nullish(),
  createdAt: z.string(),
  /** BUYER, SELLER, USER (either side), CONSULTANT, CHATBOT, SYSTEM */
  author: PersonSchema,
  text: z.string().nullish(),
  subject: z.string().nullish(),
  relatesTo: z
    .object({
      offer: z.object({ id: z.string() }).nullish(),
      order: z.object({ id: z.string() }).nullish(),
    })
    .nullish(),
  attachments: z
    .array(
      z.object({
        id: z.string().nullish(),
        fileName: z.string(),
        mimeType: z.string().nullish(),
        /** NEW, SAFE, UNSAFE, EXPIRED. Only a SAFE file can be read, for 6 months. */
        status: z.string().nullish(),
      }),
    )
    .nullish(),
});
export type AllegroMessage = z.output<typeof MessageSchema>;

const NextPageSchema = z.object({ id: z.string() }).nullish();

export type AllegroPage<T> = {
  items: T[];
  /** How many entries did not fit the schema and were left out. The caller reports it. */
  unreadable: number;
  nextPageId: string | null;
};

/** One page of threads of both types, the newest last message first. It does not say who wrote last nor the offer. */
export async function fetchMessageThreads(
  pageId?: string,
): Promise<AllegroPage<AllegroMessageThread>> {
  const page = z
    .object({ threads: z.array(z.unknown()), nextPage: NextPageSchema })
    .parse(
      await allegroRequest<unknown>({
        path: "/messaging/threads",
        query: { limit: PAGE_LIMIT, "page.id": pageId },
        headers: BETA_HEADERS,
        errorMessage: "Błąd podczas pobierania wiadomości",
        timeoutMs: READ_TIMEOUT_MS,
      }),
    );
  return {
    ...readable(MessageThreadSchema, page.threads),
    nextPageId: page.nextPage?.id ?? null,
  };
}

/** AllegroError with status 404 when there is no such thread. */
export async function fetchMessageThread(
  threadId: string,
): Promise<AllegroMessageThread> {
  return MessageThreadSchema.parse(
    await allegroRequest<unknown>({
      path: threadPath(threadId),
      headers: BETA_HEADERS,
      errorMessage: "Błąd podczas pobierania wątku",
      timeoutMs: READ_TIMEOUT_MS,
    }),
  );
}

/** One page of messages. The order is not documented for every case, so sort by `createdAt`. */
export async function fetchThreadMessages(
  threadId: string,
  pageId?: string,
): Promise<AllegroPage<AllegroMessage>> {
  const page = z
    .object({ messages: z.array(z.unknown()), nextPage: NextPageSchema })
    .parse(
      await allegroRequest<unknown>({
        path: `${threadPath(threadId)}/messages`,
        query: { limit: PAGE_LIMIT, "page.id": pageId },
        headers: BETA_HEADERS,
        errorMessage: "Błąd podczas pobierania rozmowy",
        timeoutMs: READ_TIMEOUT_MS,
      }),
    );
  return {
    ...readable(MessageSchema, page.messages),
    nextPageId: page.nextPage?.id ?? null,
  };
}

/**
 * Sends a message, at most 2000 characters. Status 0 or 5xx of the `AllegroError` means that the outcome is unknown: read
 * the thread before another try. 409: the thread is closed. Allegro takes one write per second for a user.
 */
export async function sendThreadMessage(
  threadId: string,
  message: { text: string; attachmentIds: string[] },
): Promise<AllegroMessage> {
  return knownOutcome(
    "Błąd podczas wysyłania wiadomości",
    async (errorMessage) =>
      MessageSchema.parse(
        await allegroRequest<unknown>({
          method: "POST",
          path: `${threadPath(threadId)}/messages`,
          body: {
            text: message.text,
            attachments: message.attachmentIds.map((id) => ({ id })),
          },
          headers: BETA_HEADERS,
          errorMessage,
          timeoutMs: WRITE_TIMEOUT_MS,
        }),
      ),
  );
}

export async function markThreadRead(threadId: string): Promise<void> {
  await allegroRequest<unknown>({
    method: "PUT",
    path: `${threadPath(threadId)}/read`,
    body: { read: true },
    headers: BETA_HEADERS,
    errorMessage: "Błąd podczas oznaczania wiadomości jako przeczytanej",
    timeoutMs: WRITE_TIMEOUT_MS,
  });
}

/** Declares and uploads a file. The id goes to `sendThreadMessage`. A file without a message reaches nobody. */
export async function uploadMessageAttachment(file: {
  name: string;
  mimeType: string;
  content: Uint8Array;
}): Promise<string> {
  const errorMessage = "Błąd podczas wysyłania załącznika";
  const { id } = z.object({ id: z.string() }).parse(
    await allegroRequest<unknown>({
      method: "POST",
      path: "/messaging/message-attachments",
      // `filename` here, `fileName` in the attachments of an issue.
      body: { filename: file.name, size: file.content.byteLength },
      headers: BETA_HEADERS,
      errorMessage,
      timeoutMs: WRITE_TIMEOUT_MS,
    }),
  );
  // The `Location` of the answer points to another host, which refused the upload on the sandbox. This address works.
  await allegroRequest<unknown>({
    method: "PUT",
    path: `/messaging/message-attachments/${encodeURIComponent(id)}`,
    body: file.content,
    headers: { ...BETA_HEADERS, "Content-Type": file.mimeType },
    errorMessage,
    timeoutMs: WRITE_TIMEOUT_MS,
  });
  return id;
}

export async function fetchMessageAttachment(id: string): Promise<Buffer> {
  return allegroRequestFile({
    path: `/messaging/message-attachments/${encodeURIComponent(id)}`,
    headers: { Accept: "*/*" },
    errorMessage: "Błąd podczas pobierania załącznika",
    timeoutMs: READ_TIMEOUT_MS,
  });
}

const threadPath = (threadId: string) =>
  `/messaging/threads/${encodeURIComponent(threadId)}`;
