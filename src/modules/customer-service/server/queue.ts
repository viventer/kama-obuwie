import "server-only";

import { getPolandDateString } from "@/lib/datetime";
import type { CustomerThread, ThreadTab } from "../schemas";
import type { IndicatorItem, TabCount } from "../types";
import { firstReplyDue } from "./dates";
import { isUndecidedClaim, isUrgentClaim } from "./state";

// Which threads wait and in what order (spec §3.2 and §3.3). The list, its counters and the indicator all use these rules,
// so they cannot disagree. Everything here is pure.

export type SavedThread = CustomerThread & { id: string };

/** "W toku": only these states wait for something. A claim without a decision is always in one of them. */
export const OPEN_STATES = ["TO_REPLY", "REMINDER"] as const;
export const isOpen = ({ state }: CustomerThread): boolean =>
  state === "TO_REPLY" || state === "REMINDER";

/** "Uznanie niedokończone": the message got through and the decision did not. */
export const isUnfinished = (thread: CustomerThread): boolean =>
  isUndecidedClaim(thread) &&
  thread.claimProgress?.returnMethod === "RETURN_NOT_REQUIRED" &&
  thread.claimProgress.decidedAt === null;

export const reminderDay = ({
  state,
  reminderAt,
}: CustomerThread): string | null =>
  state === "REMINDER" && reminderAt
    ? getPolandDateString(new Date(reminderAt))
    : null;

const hasLaterReminder = (thread: CustomerThread, now: Date): boolean => {
  const day = reminderDay(thread);
  return day !== null && day > getPolandDateString(now);
};

/** Waits for a later day: at the bottom of "W toku" and in no counter. Not for an urgent claim or an unfinished one. */
export const isPostponed = (thread: CustomerThread, now: Date): boolean =>
  hasLaterReminder(thread, now) &&
  !isUrgentClaim(thread, now) &&
  !isUnfinished(thread);

const isCounted = (thread: CustomerThread, now: Date): boolean =>
  isOpen(thread) && !isPostponed(thread, now);

export const firstReplyDueAt = (thread: CustomerThread): string | null =>
  thread.tab === "DISPUTES" && isOpen(thread) && !thread.hasOurReply
    ? firstReplyDue(thread.firstBuyerMessageAt)
    : null;

const byTime = (a: string, b: string): number => Date.parse(a) - Date.parse(b);

/** The order of "W toku": messages and discussions from the oldest, claims from the last filed or the nearest due date. */
export const compareOpen =
  (sort: "filed" | "due", now: Date) =>
  (a: CustomerThread, b: CustomerThread): number =>
    Number(isPostponed(a, now)) - Number(isPostponed(b, now)) ||
    (a.tab === "CLAIMS"
      ? compareClaims(sort)(a, b)
      : byTime(a.lastMessageAt, b.lastMessageAt));

/** The order of "Zakończone", "Wszystkie" and a search. */
export const compareAll =
  (sort: "filed" | "due") =>
  (a: CustomerThread, b: CustomerThread): number =>
    a.tab === "CLAIMS"
      ? compareClaims(sort)(a, b)
      : byTime(b.lastMessageAt, a.lastMessageAt);

const compareClaims =
  (sort: "filed" | "due") =>
  (a: CustomerThread, b: CustomerThread): number => {
    const filed = byTime(b.firstBuyerMessageAt, a.firstBuyerMessageAt);
    if (sort === "filed") return filed;
    // A decided claim has no date to wait for.
    const due = (thread: CustomerThread) =>
      isUndecidedClaim(thread) && thread.decisionDueDate
        ? Date.parse(thread.decisionDueDate)
        : Number.MAX_SAFE_INTEGER;
    return due(a) - due(b) || filed;
  };

export function countTabs(
  threads: CustomerThread[],
  now: Date,
): Record<ThreadTab, TabCount> {
  const count = (tab: ThreadTab): TabCount => {
    const counted = threads.filter(
      (thread) => thread.tab === tab && isCounted(thread, now),
    );
    return {
      count: counted.length,
      isUrgent: counted.some((thread) => isUrgentClaim(thread, now)),
    };
  };
  return {
    MESSAGES: count("MESSAGES"),
    DISPUTES: count("DISPUTES"),
    CLAIMS: count("CLAIMS"),
  };
}

/** Why a thread waits: the place in the preview of the indicator, and since or until when. */
function waitingOf(
  thread: CustomerThread,
  now: Date,
): { rank: number; at: string; why: IndicatorItem["why"] } {
  if (isUrgentClaim(thread, now) && thread.decisionDueDate) {
    const dueAt = thread.decisionDueDate;
    return {
      rank: 0,
      at: dueAt,
      why: {
        kind: "CLAIM_DUE",
        dueAt,
        hasLaterReminder: hasLaterReminder(thread, now),
      },
    };
  }
  const dueAt = firstReplyDueAt(thread);
  if (dueAt) return { rank: 1, at: dueAt, why: { kind: "FIRST_REPLY", dueAt } };
  const since =
    thread.state === "REMINDER" && thread.reminderAt
      ? thread.reminderAt
      : thread.lastMessageAt;
  return {
    rank: 2,
    at: since,
    why: isUnfinished(thread)
      ? { kind: "UNFINISHED" }
      : thread.state === "REMINDER"
        ? { kind: "REMINDER" }
        : { kind: "WAITING", since },
  };
}

/** What the indicator shows after a click, at most 6. */
export const previewOf = (
  threads: SavedThread[],
  now: Date,
): { thread: SavedThread; why: IndicatorItem["why"] }[] =>
  threads
    .filter((thread) => isCounted(thread, now))
    .map((thread) => ({ thread, ...waitingOf(thread, now) }))
    .sort((a, b) => a.rank - b.rank || byTime(a.at, b.at))
    .slice(0, 6)
    .map(({ thread, why }) => ({ thread, why }));
