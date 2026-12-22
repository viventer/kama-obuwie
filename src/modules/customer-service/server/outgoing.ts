import "server-only";

import { randomUUID } from "node:crypto";
import { AllegroError } from "@/integrations/allegro/client";
import { markThreadRead } from "@/integrations/allegro/messaging";
import { getProposalVersion, markProposalAccepted } from "@/server/ai/service";
import type { Actor } from "@/server/auth/permissions";
import { authorize } from "@/server/auth/permissions";
import { AppError, logError } from "@/server/errors";
import { adminDB } from "@/server/firebase";
import { redis } from "@/server/redis";
import { isSubjectKeyOf } from "../proposalKeys";
import {
  type CustomerThread,
  REPLY_LOG_COLLECTION,
  type ReplyLogEntry,
  ReplyLogEntrySchema,
  ReplyOutputSchema,
  type SentProposal,
} from "../schemas";
import { unfilledFields } from "../templateFields";
import type { ThreadMessage } from "../types";
import { changeThread } from "./threads";

// What sending a message (sending.ts) and accepting a claim (claims.ts) share: who may send, one sending at a time, what
// has already arrived, and what is written down afterwards.

export type PersonActor = Extract<Actor, { kind: "user" }>;

/** Nothing goes to a buyer without a person with a session (K3): `authorize` alone lets "System" through. Notes too. */
export function requirePerson(actor: Actor): PersonActor {
  authorize(actor, "panel.access");
  if (actor.kind !== "user")
    throw new AppError(
      "FORBIDDEN",
      "To może zrobić tylko zalogowany pracownik.",
    );
  return actor;
}

export function checkText(
  thread: CustomerThread,
  text: string,
  proposal: SentProposal,
): void {
  const [field] = unfilledFields(text);
  if (field)
    throw new AppError(
      "INVALID",
      `Uzupełnij albo usuń pole ${field} przed wysłaniem.`,
    );
  if (proposal && !isSubjectKeyOf(thread, proposal.subjectKey))
    throw new AppError(
      "INVALID",
      "Ta propozycja jest z innego wątku. Odśwież stronę.",
    );
}

/** Longer than all requests of one sending. A server that died in the middle frees the thread after it. */
const LOCK_S = 5 * 60;
const RELEASE = `
if redis.call("GET", KEYS[1]) == ARGV[1] then return redis.call("DEL", KEYS[1]) end
return 0
`;

/** One sending in a thread at a time: two clicks or two people would both see that nothing has arrived yet. */
export async function oneAtATime<T>(
  threadId: string,
  send: () => Promise<T>,
): Promise<T> {
  const key = `customerService:sending:${threadId}`;
  const token = randomUUID();
  if (!(await redis.set(key, token, { nx: true, ex: LOCK_S })))
    throw new AppError(
      "CONFLICT",
      "W tym wątku trwa już wysyłanie. Odśwież stronę za chwilę.",
    );
  try {
    return await send();
  } finally {
    await redis
      .eval(RELEASE, [key], [token])
      .catch((error) => logError("customerService.unlock", error, threadId));
  }
}

/** Allegro may have carried the request out. Every other error means that it did not. */
export const isOutcomeUnknown = (error: unknown): boolean =>
  error instanceof AllegroError && (error.status === 0 || error.status >= 500);

const sameText = (a: string, b: string): boolean => {
  const plain = (text: string) =>
    text.normalize("NFC").replace(/\s+/g, " ").trim();
  return plain(a) === plain(b);
};

type Newer =
  /** An earlier try arrived. */
  | { status: "ARRIVED"; message: ThreadMessage }
  /** Somebody has written since the thread was opened. */
  | { status: "NEW_MESSAGE"; messages: ThreadMessage[] }
  | { status: "NOTHING" };

/**
 * What came after the last message the administrator saw. Our own message with the same text is an earlier try whose
 * answer was lost (K9). A message of the buyer or another one of ours stops the sending. When the conversation cannot be
 * read whole, nobody knows what has arrived, so nothing is sent.
 */
export function whatIsNewer(
  conversation: { messages: ThreadMessage[]; unreadable: number },
  lastSeenMessageId: string,
  text: string,
): Newer {
  const { messages, unreadable } = conversation;
  const seen = messages.findIndex(({ id }) => id === lastSeenMessageId);
  if (unreadable > 0)
    throw new AppError(
      "EXTERNAL",
      "Nie udało się odczytać całej rozmowy, więc nic nie wysłaliśmy. Sprawdź w Allegro.",
    );
  if (seen === -1)
    throw new AppError(
      "CONFLICT",
      "Rozmowa zmieniła się w Allegro. Odśwież stronę.",
    );
  const newer = messages
    .slice(seen + 1)
    .filter(({ from }) => from !== "ALLEGRO");
  const message = newer.find(
    (candidate) => candidate.from === "US" && sameText(candidate.text, text),
  );
  if (message) return { status: "ARRIVED", message };
  return newer.length > 0
    ? { status: "NEW_MESSAGE", messages: newer }
    : { status: "NOTHING" };
}

export type SentMessage = { id: string; at: string };

/**
 * Sends once. When Allegro does not say whether it took the message, reads the conversation: a message that is there was
 * sent. When it is not there or cannot be read, nobody knows, so a person has to look.
 */
export async function sendOnce(
  send: () => Promise<SentMessage>,
  findArrived: () => Promise<ThreadMessage | null>,
): Promise<SentMessage> {
  try {
    return await send();
  } catch (error) {
    if (!isOutcomeUnknown(error)) throw error;
    const arrived = await findArrived().catch(() => null);
    if (arrived) return arrived;
    throw new AppError(
      "EXTERNAL",
      "Nie wiadomo, czy wiadomość dotarła. Sprawdź w Allegro, zanim wyślesz ją ponownie.",
    );
  }
}

/** What a sent message changes in the thread. A message of the buyer that came meanwhile stays the last one. */
export const afterOurMessage = (
  thread: CustomerThread,
  sent: SentMessage,
): Partial<CustomerThread> =>
  thread.lastMessageFrom === "BUYER" &&
  Date.parse(thread.lastMessageAt) > Date.parse(sent.at)
    ? { hasOurReply: true, state: "TO_REPLY", reminderAt: null }
    : {
        hasOurReply: true,
        lastMessageAt: sent.at,
        lastMessageId: sent.id,
        lastMessageFrom: "SELLER",
        // Only messages end by themselves: a discussion or a claim waits until somebody marks it (K8).
        state: thread.tab === "MESSAGES" ? "RESOLVED" : "TO_REPLY",
        reminderAt: null,
      };

/** The message is already with the buyer, so a failure from here on is a warning and never an error. */
export async function saveAfterSending(
  threadId: string,
  change: (thread: CustomerThread) => Partial<CustomerThread>,
): Promise<string[]> {
  try {
    await changeThread(threadId, change);
    return [];
  } catch (error) {
    logError("customerService.saveAfterSending", error, threadId);
    return [
      "Wysłano, ale nie udało się zapisać stanu wątku. Nie wysyłaj ponownie, stan odświeży się przy następnym pobraniu z Allegro.",
    ];
  }
}

type Used = Pick<ReplyLogEntry, "templateId" | "variantId">;

/** The template and the variant of a sent reply: of its version, or of the proposal it was written instead of. */
export async function templateOf(
  actor: PersonActor,
  thread: CustomerThread,
  proposal: SentProposal,
): Promise<Used> {
  if (!proposal) {
    const { templateId = null, variantId = null } =
      thread.proposal?.forMessageId === thread.lastMessageId
        ? thread.proposal
        : {};
    return { templateId, variantId };
  }
  const { output } = await getProposalVersion(
    actor,
    proposal.subjectKey,
    proposal.n,
  );
  const answer = ReplyOutputSchema.safeParse(output).data?.answer;
  return answer?.kind === "REPLY"
    ? { templateId: answer.templateId, variantId: answer.variantId }
    : { templateId: null, variantId: null };
}

/** The statistics (K14), the acceptance of the proposal (K24) and "read" in Allegro. Returns warnings. */
export async function recordSending(
  actor: PersonActor,
  threadId: string,
  thread: CustomerThread,
  proposal: SentProposal,
  readTemplate: () => Promise<Used>,
): Promise<string[]> {
  const warnings: string[] = [];
  try {
    const used = await readTemplate().catch((error) => {
      // A message without its template still counts.
      logError("customerService.templateOf", error, threadId);
      return { templateId: null, variantId: null };
    });
    await adminDB.collection(REPLY_LOG_COLLECTION).add(
      ReplyLogEntrySchema.parse({
        at: new Date().toISOString(),
        ...used,
        result: !proposal ? "MANUAL" : proposal.edited ? "EDITED" : "UNCHANGED",
        tab: thread.tab,
        by: actor.userId,
      }),
    );
  } catch (error) {
    logError("customerService.replyLog", error, threadId);
    warnings.push("Nie udało się zapisać statystyki tej odpowiedzi.");
  }
  if (proposal)
    try {
      const { subjectKey, n, edited } = proposal;
      await markProposalAccepted(actor, subjectKey, n, { edited });
    } catch (error) {
      logError("customerService.markProposalAccepted", error, threadId);
    }
  if (thread.source === "MESSAGING")
    try {
      await markThreadRead(thread.allegroId);
    } catch (error) {
      logError("customerService.markThreadRead", error, threadId);
      warnings.push(
        "Nie udało się oznaczyć rozmowy jako przeczytanej w Allegro.",
      );
    }
  return warnings;
}
