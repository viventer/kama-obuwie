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
