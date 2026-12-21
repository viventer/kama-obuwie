import "server-only";

import { isDeepStrictEqual } from "node:util";
import type { AllegroIssue } from "@/integrations/allegro/issues";
import { fetchIssue } from "@/integrations/allegro/issues";
import type { AllegroMessageThread } from "@/integrations/allegro/messaging";
import { fetchMessageThread } from "@/integrations/allegro/messaging";
import { AppError } from "@/server/errors";
import { threadIdOf } from "../proposalKeys";
import type { CustomerThread, ThreadSource, ThreadTab } from "../schemas";
import type { ThreadMessage } from "../types";
import {
  isOurLogin,
  isoTime,
  lastOfSides,
  readIssueConversation,
  readMessagingConversation,
} from "./conversation";
import { stateAfterReading } from "./state";
import { writeThread } from "./threads";

/** What Allegro says about a thread. The rest of `CustomerThread` is ours, and a reading must not lose it. */
type Facts = Omit<
  CustomerThread,
  | "state"
  | "reminderAt"
  | "note"
  | "proposal"
  | "answers"
  | "claimProgress"
  | "updatedAt"
>;
export type Reading = {
  facts: Facts;
  messageIds: Set<string>;
  /** Messages that could not be read. */
  unreadable: number;
};

export type ThreadToRead = {
  source: ThreadSource;
  allegroId: string;
};

/** How many times a thread is read again because somebody changed it during the reading. */
const ATTEMPTS = 3;

/** Reads a thread from Allegro and saves what it says. Returns how many of its messages could not be read. */
export async function readAndSave(thread: ThreadToRead): Promise<number> {
  for (let attempt = 0; attempt < ATTEMPTS; attempt += 1) {
    const startedAt = new Date().toISOString();
    const reading = await readFacts(thread);
    if (await saveReading(reading, startedAt)) return reading.unreadable;
  }
  throw new AppError("CONFLICT", "Wątek zmienia się w trakcie odczytu.");
}

const readFacts = async ({
  source,
  allegroId,
}: ThreadToRead): Promise<Reading> =>
  source === "MESSAGING"
    ? readMessaging(await fetchMessageThread(allegroId))
    : readIssue(await fetchIssue(allegroId));

async function readMessaging(thread: AllegroMessageThread): Promise<Reading> {
  const { messages, raw, unreadable } = await readMessagingConversation(
    thread.id,
  );
  const buyerIndex = messages.findIndex(({ from }) => from === "BUYER");
  const buyerLogin =
    thread.participants?.find(({ login }) => login && !isOurLogin(login))
      ?.login ?? raw[buyerIndex]?.author.login;
  const order = thread.orders?.[0];
  const offerId = raw.findLast(({ relatesTo }) => relatesTo?.offer)?.relatesTo
    ?.offer?.id;
  const orderId = raw.findLast(({ relatesTo }) => relatesTo?.order)?.relatesTo
    ?.order?.id;
  return {
    facts: {
      source: "MESSAGING",
      allegroId: thread.id,
      tab: thread.type === "POST_PURCHASE_ISSUE" ? "DISPUTES" : "MESSAGES",
      buyerLogin: buyerLogin ?? "",
      allegroOrderId: orderId ?? order?.id ?? null,
      allegroOfferId: offerId ?? order?.offers?.[0]?.id ?? null,
      reason:
        thread.subType ?? raw.find(({ subject }) => subject)?.subject ?? null,
      allegroStatus: thread.status,
      decisionDueDate: null,
      firstBuyerMessageAt: (messages[buyerIndex] ?? lastOf(messages)).at,
      ...lastMessageOf(messages),
      isFreeReturnAvailable: null,
      hasOurReply: messages.some(({ from }) => from === "US"),
    },
    messageIds: new Set(messages.map(({ id }) => id)),
    unreadable,
  };
}

export const tabOfIssue = ({ type }: AllegroIssue): ThreadTab =>
  type === "CLAIM" ? "CLAIMS" : "DISPUTES";

/** What the list of issues already says, so an issue is read only when one of these or its last message is new. */
export const listedFacts = (
  issue: AllegroIssue,
): Pick<
  Facts,
  "allegroStatus" | "decisionDueDate" | "isFreeReturnAvailable"
> => ({
  allegroStatus: issue.currentState.status,
  decisionDueDate: issue.decisionDueDate
    ? isoTime(issue.decisionDueDate)
    : null,
  isFreeReturnAvailable: issue.currentState.isFreeReturnAvailable ?? null,
});

async function readIssue(issue: AllegroIssue): Promise<Reading> {
  const { messages, unreadable } = await readIssueConversation(issue);
  const answered = issue.chat?.lastMessage?.status;
  return {
    facts: {
      source: "ISSUES",
      allegroId: issue.id,
      tab: tabOfIssue(issue),
      buyerLogin: issue.buyer.login,
      allegroOrderId: issue.checkoutForm?.id ?? null,
      allegroOfferId: issue.offer?.id ?? null,
      reason: issue.reason?.type ?? issue.subject ?? null,
      ...listedFacts(issue),
      firstBuyerMessageAt: isoTime(issue.openedDate),
      ...lastMessageOf(messages),
      hasOurReply:
        messages.some(({ from }) => from === "US") ||
        (Boolean(answered) && answered !== "NEW"),
    },
    messageIds: new Set(messages.map(({ id }) => id)),
    unreadable,
  };
}

function lastOf(messages: ThreadMessage[]): ThreadMessage {
  const last = lastOfSides(messages);
  if (!last) throw new AppError("EXTERNAL", "Pusta rozmowa w Allegro.");
  return last;
}

function lastMessageOf(
  messages: ThreadMessage[],
): Pick<Facts, "lastMessageAt" | "lastMessageId" | "lastMessageFrom"> {
  const { id, at, from } = lastOf(messages);
  return {
    lastMessageId: id,
    lastMessageAt: at,
    lastMessageFrom:
      from === "US" ? "SELLER" : from === "BUYER" ? "BUYER" : "OTHER",
  };
}

/** False when the thread was changed after `startedAt`: the reading may miss that change, so it has to be made again. */
async function saveReading(
  reading: Reading,
  startedAt: string,
): Promise<boolean> {
  let isCurrent = true;
  await writeThread(threadIdOf(reading.facts), (saved) => {
    isCurrent = !saved || saved.updatedAt < startedAt;
    if (!isCurrent) return null;
    const next = mergeReading(saved, reading);
    return isDeepStrictEqual(next, saved) ? null : next;
  });
  return isCurrent;
}

export function mergeReading(
  saved: CustomerThread | null,
  { facts, messageIds }: Pick<Reading, "facts" | "messageIds">,
): CustomerThread {
  // Allegro may show our new message with a delay: a conversation without it must not bring back the older state.
  const isBehind =
    saved !== null &&
    !messageIds.has(saved.lastMessageId) &&
    Date.parse(facts.lastMessageAt) < Date.parse(saved.lastMessageAt);
  const current: Facts = isBehind
    ? {
        ...facts,
        lastMessageAt: saved.lastMessageAt,
        lastMessageId: saved.lastMessageId,
        lastMessageFrom: saved.lastMessageFrom,
      }
    : facts;
  const state = stateAfterReading(saved, current);
  const isNewFromBuyer =
    current.lastMessageFrom === "BUYER" &&
    current.lastMessageId !== saved?.lastMessageId;
  return {
    ...current,
    hasOurReply: current.hasOurReply || (saved?.hasOurReply ?? false),
    state,
    reminderAt: state === "REMINDER" ? (saved?.reminderAt ?? null) : null,
    note: saved?.note ?? null,
    proposal: isNewFromBuyer ? null : (saved?.proposal ?? null),
    answers: isNewFromBuyer ? null : (saved?.answers ?? null),
    claimProgress: saved?.claimProgress ?? null,
    updatedAt: saved?.updatedAt ?? "",
  };
}
