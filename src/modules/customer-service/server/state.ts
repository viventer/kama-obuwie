import "server-only";

import type { CustomerThread, ThreadState } from "../schemas";

/** What one reading of Allegro says about a thread. */
export type ThreadReading = Pick<
  CustomerThread,
  "tab" | "allegroStatus" | "lastMessageId" | "lastMessageFrom"
>;

/**
 * Owner: S1. Our state after a reading (spec §3.4). `saved` null: a new thread. A new message of the buyer always gives
 * TO_REPLY, an entry of Allegro alone changes nothing, an answer from Sales Center takes a message off the list, an end
 * in Allegro gives CLOSED (K2).
 */
export function stateAfterReading(
  _saved: CustomerThread | null,
  _reading: ThreadReading,
): ThreadState {
  throw new Error("not implemented");
}

/** Owner: S1. A claim without a decision that is due in 3 days or less, whatever its state (K13). */
export function isUrgentClaim(_thread: CustomerThread, _now: Date): boolean {
  throw new Error("not implemented");
}
