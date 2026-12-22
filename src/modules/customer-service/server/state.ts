import "server-only";

import { getPolandDateString } from "@/lib/datetime";
import type { CustomerThread, ThreadState } from "../schemas";
import { daysBetween } from "./dates";

/** What one reading of Allegro says about a thread. */
export type ThreadReading = Pick<
  CustomerThread,
  "tab" | "allegroStatus" | "lastMessageId" | "lastMessageFrom"
>;

type ThreadStatus = Pick<CustomerThread, "tab" | "allegroStatus">;

/** Ended in Allegro: takes no messages and waits for nobody. A decided claim is not ended, a person marks it. */
export const isEnded = (allegroStatus: string): boolean =>
  allegroStatus === "CLOSED" || allegroStatus === "DISPUTE_CLOSED";

/** The only status in which Allegro waits for our decision. */
export const isUndecidedClaim = ({ tab, allegroStatus }: ThreadStatus) =>
  tab === "CLAIMS" && allegroStatus === "CLAIM_SUBMITTED";

/**
 * A discussion or a claim that still runs in Allegro. DISPUTE_UNRESOLVED does not: nobody knows whether it ever ends, so
 * only a new message brings it to the list.
 */
export const isRunning = ({ tab, allegroStatus }: ThreadStatus): boolean =>
  isUndecidedClaim({ tab, allegroStatus }) ||
  (tab === "DISPUTES" &&
    !isEnded(allegroStatus) &&
    allegroStatus !== "DISPUTE_UNRESOLVED");

/**
 * Our state after a reading (spec §3.4). `saved` null: a new thread. A new message of the buyer always gives TO_REPLY, an
 * entry of Allegro alone changes nothing, an answer from Sales Center takes a message off the list, an end in Allegro
 * gives CLOSED (K2).
 */
export function stateAfterReading(
  saved: CustomerThread | null,
  reading: ThreadReading,
): ThreadState {
  if (isEnded(reading.allegroStatus)) return "CLOSED";
  const byBuyer = reading.lastMessageFrom === "BUYER";
  if (!saved || saved.state === "CLOSED")
    // New, or opened again in Allegro.
    return byBuyer || isRunning(reading) ? "TO_REPLY" : "RESOLVED";
  if (saved.lastMessageId !== reading.lastMessageId) {
    if (byBuyer) return "TO_REPLY";
    if (reading.tab === "MESSAGES" && saved.state === "TO_REPLY")
      return reading.lastMessageFrom === "SELLER" ? "RESOLVED" : saved.state;
  }
  // A claim opened again: it cannot stay "Rozwiązane" without a decision (K19).
  if (isUndecidedClaim(reading) && saved.state === "RESOLVED")
    return "TO_REPLY";
  return saved.state;
}

/** A claim without a decision that is due in 3 days or less, whatever its state (K13). */
export function isUrgentClaim(thread: CustomerThread, now: Date): boolean {
  return (
    isUndecidedClaim(thread) &&
    thread.decisionDueDate !== null &&
    daysBetween(
      getPolandDateString(now),
      getPolandDateString(new Date(thread.decisionDueDate)),
    ) <= 3
  );
}

/** What Allegro says about a thread. The rest of `CustomerThread` is ours, and a reading must not lose it. */
export type Facts = Omit<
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

/**
 * The saved thread after a reading. A reminder, a note and `claimProgress` of a person are never lost. With messages
 * that could not be read, the newest one of the buyer may be among them: the readable rest never takes a thread out of
 * TO_REPLY, and a new thread waits (K1).
 */
export function mergeReading(
  saved: CustomerThread | null,
  {
    facts,
    messageIds,
    unreadable = 0,
  }: Pick<Reading, "facts" | "messageIds"> & { unreadable?: number },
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
  const read = stateAfterReading(saved, current);
  const state =
    unreadable > 0 &&
    read !== "CLOSED" &&
    (!saved || saved.state === "TO_REPLY")
      ? "TO_REPLY"
      : read;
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
