import "server-only";

import { getPolandDateString } from "@/lib/datetime";
import type { Actor } from "@/server/auth/permissions";
import { authorize } from "@/server/auth/permissions";
import { AppError } from "@/server/errors";
import type {
  CustomerThread,
  ResolveThread,
  SaveNote,
  SetReminder,
} from "../schemas";
import { reminderTime } from "./dates";
import { type PersonActor, requirePerson } from "./outgoing";
import { markOpened } from "./people";
import { isUndecidedClaim } from "./state";
import { refreshSummaryAfterChange } from "./summary";
import { changeThread } from "./threads";

export { claimTask } from "../tasks/claim";
export { replyTask } from "../tasks/reply";
export { acceptClaim, finishClaim } from "./claims";
export { isSyncTime } from "./dates";
export {
  answerQuestions,
  chooseVariant,
  requestClaimMessage,
  requestReply,
} from "./proposals";
export { sendMessage } from "./sending";
export { syncCustomerService } from "./sync";
export { saveVariant } from "./templates";

/** AppError CONFLICT for a claim without a decision (K19). */
export async function resolveThread(
  actor: Actor,
  { threadId, note }: ResolveThread,
): Promise<void> {
  const person = requirePerson(actor);
  await changeState(threadId, (thread) => {
    if (isUndecidedClaim(thread))
      throw new AppError(
        "CONFLICT",
        "Ta reklamacja czeka na decyzję. Uznaj ją w panelu albo odrzuć w Allegro.",
      );
    refuseEnded(thread);
    return {
      state: "RESOLVED",
      reminderAt: null,
      ...(note !== undefined && { note: noteBy(person, note) }),
    };
  });
}

/** Only messages. */
export async function markNoReplyNeeded(
  actor: Actor,
  threadId: string,
): Promise<void> {
  authorize(actor, "panel.access");
  await changeState(threadId, (thread) => {
    if (thread.tab !== "MESSAGES")
      throw new AppError(
        "INVALID",
        "„Nie wymaga odpowiedzi” jest tylko w wiadomościach.",
      );
    refuseEnded(thread);
    return { state: "NO_REPLY_NEEDED", reminderAt: null };
  });
}

/** "Cofnij": NO_REPLY_NEEDED is TO_REPLY again. Does nothing in another state. */
export async function undoNoReplyNeeded(
  actor: Actor,
  threadId: string,
): Promise<void> {
  authorize(actor, "panel.access");
  await changeState(threadId, ({ state }) =>
    state === "NO_REPLY_NEEDED" ? { state: "TO_REPLY" } : null,
  );
}

export async function setReminder(
  actor: Actor,
  { threadId, day, note }: SetReminder,
): Promise<void> {
  const person = requirePerson(actor);
  if (day <= getPolandDateString())
    throw new AppError("INVALID", "Wybierz dzień od jutra.");
  await changeState(threadId, (thread) => {
    refuseEnded(thread);
    return {
      state: "REMINDER",
      reminderAt: reminderTime(day),
      note: noteBy(person, note),
    };
  });
}

export async function saveNote(
  actor: Actor,
  { threadId, note }: SaveNote,
): Promise<void> {
  const person = requirePerson(actor);
  await changeThread(threadId, () => ({ note: noteBy(person, note) }));
}

/**
 * The page calls it when a thread is opened and every minute after that; the mark goes away after 2 minutes. Returns the
 * first name of someone else who has it open.
 */
export async function markThreadOpened(
  actor: Actor,
  threadId: string,
): Promise<{ openedBy: string | null }> {
  return { openedBy: await markOpened(requirePerson(actor), threadId) };
}

const noteBy = (
  { userId }: PersonActor,
  text: string | null,
): CustomerThread["note"] =>
  text === null ? null : { text, by: userId, at: new Date().toISOString() };

function refuseEnded({ state }: CustomerThread): void {
  if (state === "CLOSED")
    throw new AppError("CONFLICT", "Ta sprawa jest już zamknięta w Allegro.");
}

async function changeState(
  threadId: string,
  change: Parameters<typeof changeThread>[1],
): Promise<void> {
  await changeThread(threadId, change);
  await refreshSummaryAfterChange();
}
