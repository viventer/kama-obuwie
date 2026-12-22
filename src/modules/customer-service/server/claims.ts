import "server-only";

import {
  type AllegroIssue,
  acceptIssueClaim,
  type ClaimAcceptance,
  fetchIssue,
  sendIssueMessage,
} from "@/integrations/allegro/issues";
import { getPolandDateString } from "@/lib/datetime";
import { formatZloty, pln } from "@/lib/money";
import type { Actor } from "@/server/auth/permissions";
import { AppError, logError } from "@/server/errors";
import {
  type AcceptClaim,
  type ClaimChoices,
  type ClaimResolution,
  type CustomerThread,
  claimStageOf,
  NOTE_MAX,
} from "../schemas";
import type { AcceptClaimResult, ClaimRefund } from "../types";
import {
  claimedValue,
  claimRefund,
  decisionOf,
  returnReminder,
} from "./claim-context";
import { readIssueConversation } from "./conversation";
import { addWorkingDays, reminderTime } from "./dates";
import { type OrderData, readOrderData } from "./order-context";
import {
  afterOurMessage,
  checkText,
  isOutcomeUnknown,
  oneAtATime,
  type PersonActor,
  recordSending,
  requirePerson,
  type SentMessage,
  saveAfterSending,
  sendOnce,
  whatIsNewer,
} from "./outgoing";
import { isUnfinished } from "./queue";
import { upload } from "./sending";
import { refreshSummaryAfterChange } from "./summary";
import { readTemplates } from "./templates";
import { changeThread, readThread } from "./threads";

type Progress = NonNullable<CustomerThread["claimProgress"]>;
type Decision = Pick<Progress, "resolution" | "partialAmount">;

/**
 * "Uznaj reklamację" (spec §3.6). Refuses a partial refund above the value of the claimed pieces (K12), a
 * `proposal` of another thread (`isSubjectKeyOf`) and the free return when Allegro does not offer it (K11). With a return
 * sends only the request and sets the reminder (K10). Never repeats a decision: a status other than CLAIM_SUBMITTED
 * means that it is made (K9).
 */
export async function acceptClaim(
  actor: Actor,
  input: AcceptClaim,
): Promise<AcceptClaimResult> {
  const person = requirePerson(actor);
  const thread = await readClaim(input.threadId);
  checkText(thread, input.text, input.proposal);
  return oneAtATime(input.threadId, () => accept(person, input));
}

async function readClaim(threadId: string): Promise<CustomerThread> {
  const thread = await readThread(threadId);
  if (thread.tab !== "CLAIMS")
    throw new AppError("INVALID", "Uznać można tylko reklamację.");
  return thread;
}

async function accept(
  actor: PersonActor,
  input: AcceptClaim,
): Promise<AcceptClaimResult> {
  const { threadId, choices, text, lastSeenMessageId } = input;
  // Again, now that nobody else sends in this thread.
  const thread = await readClaim(threadId);
  const issue = await fetchIssue(thread.allegroId);
  if (issue.currentState.status !== "CLAIM_SUBMITTED")
    throw new AppError(
      "CONFLICT",
      "Decyzja w tej reklamacji już zapadła. Odśwież stronę.",
    );
  if (isUnfinished(thread))
    throw new AppError(
      "CONFLICT",
      "Wiadomość do kupującego już wysłano. Użyj „Dokończ”, aby wysłać samą decyzję.",
    );
  const order = await readOrderData(actor, thread.allegroOrderId);
  checkChoices(choices, issue, thread, claimedValue(issue, order?.stored));

  const newerNow = async () =>
    whatIsNewer(await readIssueConversation(issue), lastSeenMessageId, text);
  const newer = await newerNow();
  if (newer.status === "NEW_MESSAGE") return newer;

  const record = async () =>
    recordSending(actor, threadId, thread, input.proposal, () =>
      templateOfClaim(choices),
    );
  const { returnMethod } = choices;
  if (returnMethod === null) {
    // The return was asked for earlier: one call, the decision with the text.
    await decideOnce(issue.id, choices, text);
    const warnings = await saveDecision(threadId, choices);
    warnings.push(...(await record()));
    return accepted(actor, threadId, issue, warnings);
  }

  let sent: SentMessage;
  if (newer.status === "ARRIVED") sent = newer.message;
  else {
    const files = await upload(thread, input.label ? [input.label] : []);
    sent = await sendOnce(
      async () => ({
        id: await sendIssueMessage(issue.id, {
          type: returnMethod,
          text,
          attachmentIds: files,
        }),
        at: new Date().toISOString(),
      }),
      async () => {
        const later = await newerNow();
        return later.status === "ARRIVED" ? later.message : null;
      },
    );
  }

  const claimProgress: Progress = {
    resolution: choices.resolution,
    partialAmount: choices.partialAmount,
    returnMethod,
    messageId: sent.id,
    decidedAt: null,
  };
  if (returnMethod !== "RETURN_NOT_REQUIRED") {
    const result = await remindAboutReturn(
      actor,
      threadId,
      issue,
      sent,
      claimProgress,
    );
    result.warnings.push(...(await record()));
    return result;
  }

  // Before the decision, so an interruption leaves "Dokończ" with these choices. Without the save there is no decision:
  // the same click finds the message in Allegro and goes on from here.
  try {
    await changeThread(threadId, (current) => ({
      ...afterOurMessage(current, sent),
      claimProgress,
    }));
  } catch (error) {
    logError("customerService.claimProgress", error, threadId);
    throw new AppError(
      "EXTERNAL",
      "Wiadomość wysłano, ale decyzji jeszcze nie. Spróbuj ponownie: wiadomość nie pójdzie drugi raz.",
    );
  }
  const warnings = await record();
  return decide(actor, threadId, issue, claimProgress, text, warnings);
}

/** "Dokończ": sends only the decision, from `claimProgress`. First checks whether it did not arrive after all. */
export async function finishClaim(
  actor: Actor,
  threadId: string,
): Promise<AcceptClaimResult> {
  const person = requirePerson(actor);
  await readClaim(threadId);
  return oneAtATime(threadId, async () => {
    const thread = await readClaim(threadId);
    const { claimProgress: progress } = thread;
    if (!progress || !isUnfinished(thread))
      throw new AppError(
        "CONFLICT",
        "Nie ma czego dokończyć w tej reklamacji. Odśwież stronę.",
      );
    const issue = await fetchIssue(thread.allegroId);
    const { status } = issue.currentState;
    if (status === "CLAIM_ACCEPTED") {
      const warnings = await saveDecision(threadId, progress);
      return accepted(person, threadId, issue, warnings);
    }
    if (status !== "CLAIM_SUBMITTED")
      throw new AppError(
        "CONFLICT",
        "Decyzja w tej reklamacji już zapadła. Sprawdź w Allegro.",
      );
    const { messages } = await readIssueConversation(issue);
    const text = messages.find(({ id }) => id === progress.messageId)?.text;
    if (!text)
      throw new AppError(
        "EXTERNAL",
        "Nie znaleziono wysłanej wiadomości, więc nie wysłaliśmy decyzji. Wyślij ją w Allegro.",
      );
    return decide(person, threadId, issue, progress, text, []);
  });
}

function checkChoices(
  { resolution, partialAmount, returnMethod }: ClaimChoices,
  issue: AllegroIssue,
  { claimProgress }: CustomerThread,
  itemValue: number | null,
): void {
  const { isFreeReturnAvailable, returnRequired } = issue.currentState;
  if (returnMethod === "RETURN_ALLEGRO_FREE_RETURN" && !isFreeReturnAvailable)
    throw new AppError(
      "INVALID",
      "Darmowy zwrot Allegro nie jest dostępny w tej reklamacji. Wybierz inny sposób odesłania.",
    );
  if (returnMethod === null && !claimProgress && !returnRequired)
    throw new AppError(
      "INVALID",
      "Wybierz, czy kupujący ma odesłać towar. Nie prosiliśmy jeszcze o odesłanie.",
    );
  if (resolution !== "PARTIAL_REFUND" || partialAmount === null) return;
  if (itemValue === null)
    throw new AppError(
      "INVALID",
      "Nie znamy wartości reklamowanych sztuk, więc nie możemy sprawdzić kwoty. Zrób częściowy zwrot w Allegro.",
    );
  if (partialAmount > itemValue)
    throw new AppError(
      "INVALID",
      `Kwota nie może być większa niż wartość pozycji: ${formatZloty(itemValue / 100)}.`,
    );
}

/** Only the request went out: the thread comes back 2 working days before the due date (K10). */
async function remindAboutReturn(
  actor: PersonActor,
  threadId: string,
  issue: AllegroIssue,
  sent: SentMessage,
  claimProgress: Progress,
): Promise<Extract<AcceptClaimResult, { status: "RETURN_REQUESTED" }>> {
  const now = new Date();
  const dueAt = issue.decisionDueDate;
  const { day, isTooLate } = dueAt
    ? returnReminder(dueAt, now)
    : // Allegro always gives a date. Without it the thread must not disappear for long.
      { day: addWorkingDays(getPolandDateString(now), 2), isTooLate: false };
  const text = `Decyzja po otrzymaniu butów${
    dueAt ? `, termin ${dayAndMonth(dueAt)}` : ""
  }.`;
  const warnings = await saveAfterSending(threadId, (current) => {
    const joined = [text, current.note?.text].filter(Boolean).join("\n");
    const after = afterOurMessage(current, sent);
    return {
      ...after,
      claimProgress,
      // The buyer has written meanwhile: that waits first.
      ...(after.lastMessageId && {
        state: "REMINDER",
        reminderAt: reminderTime(day),
      }),
      // A note of a person stays under ours when both fit.
      note: {
        text: joined.length <= NOTE_MAX ? joined : text,
        by: actor.userId,
        at: now.toISOString(),
      },
    };
  });
  await refreshSummaryAfterChange();
  return {
    status: "RETURN_REQUESTED",
    sentAt: sent.at,
    reminderDay: day,
    isTooLate,
    warnings,
  };
}

const dayAndMonth = (at: string): string => {
  const [, month, day] = getPolandDateString(new Date(at)).split("-");
  return `${day}.${month}`;
};

/** The second call of an acceptance without a return. The message is already with the buyer. */
async function decide(
  actor: PersonActor,
  threadId: string,
  issue: AllegroIssue,
  decision: Decision,
  text: string,
  warnings: string[],
): Promise<AcceptClaimResult> {
  try {
    await decideOnce(issue.id, decision, text);
  } catch (error) {
    logError("customerService.decide", error, threadId);
    await refreshSummaryAfterChange();
    return {
      status: "UNFINISHED",
      reason:
        error instanceof AppError
          ? error.message
          : "Nie udało się wysłać decyzji.",
    };
  }
  warnings.push(...(await saveDecision(threadId, decision)));
  return accepted(actor, threadId, issue, warnings);
}

const ACCEPTANCES = {
  REFUND: "ACCEPTED_REFUND",
  EXCHANGE: "ACCEPTED_EXCHANGE",
  PARTIAL_REFUND: "ACCEPTED_PARTIAL_REFUND",
} as const satisfies Record<ClaimResolution, ClaimAcceptance["status"]>;

function toAcceptance(
  { resolution, partialAmount }: Decision,
  message: string,
): ClaimAcceptance {
  if (resolution !== "PARTIAL_REFUND")
    return { message, status: ACCEPTANCES[resolution] };
  if (partialAmount === null)
    throw new AppError("INVALID", "Brakuje kwoty częściowego zwrotu.");
  return {
    message,
    status: ACCEPTANCES.PARTIAL_REFUND,
    partialRefund: pln(partialAmount),
  };
}

/** One call. When its answer is lost, the status of the claim says whether the decision is made. */
async function decideOnce(
  issueId: string,
  decision: Decision,
  text: string,
): Promise<void> {
  try {
    await acceptIssueClaim(issueId, toAcceptance(decision, text));
  } catch (error) {
    if (!isOutcomeUnknown(error)) throw error;
    const status = await fetchIssue(issueId).then(
      (issue) => issue.currentState.status,
      () => null,
    );
    if (status === "CLAIM_ACCEPTED") return;
    throw new AppError(
      "EXTERNAL",
      "Nie wiadomo, czy decyzja dotarła. Sprawdź w Allegro.",
    );
  }
}

/**
 * After a return asked for in Sales Center there is no `claimProgress` yet: it gets the solution and the amount, and no
 * method, which is not known (owner, 2026-12-22).
 */
async function saveDecision(
  threadId: string,
  { resolution, partialAmount }: Decision,
): Promise<string[]> {
  const decidedAt = new Date().toISOString();
  const warnings = await saveAfterSending(threadId, ({ claimProgress }) => ({
    allegroStatus: "CLAIM_ACCEPTED",
    // Waits until somebody marks it (K8).
    state: "TO_REPLY",
    reminderAt: null,
    hasOurReply: true,
    claimProgress: {
      returnMethod: null,
      messageId: null,
      ...claimProgress,
      resolution,
      partialAmount,
      decidedAt,
    },
  }));
  await refreshSummaryAfterChange();
  return warnings;
}

/** The same rule as on the page, so the result never promises another refund than the thread shows. */
async function accepted(
  actor: PersonActor,
  threadId: string,
  issue: AllegroIssue,
  warnings: string[],
): Promise<Extract<AcceptClaimResult, { status: "ACCEPTED" }>> {
  const sentAt = new Date().toISOString();
  let refund: ClaimRefund = claimRefund(
    { status: "ACCEPTED", resolution: null, amount: null, decidedAt: null },
    null,
  );
  try {
    const thread = await readThread(threadId);
    const order: OrderData | null = await readOrderData(
      actor,
      thread.allegroOrderId,
    );
    refund = claimRefund(
      decisionOf(thread, claimedValue(issue, order?.stored)),
      order,
    );
  } catch (error) {
    logError("customerService.claimRefund", error, threadId);
  }
  return { status: "ACCEPTED", sentAt, refund, warnings };
}

/** The template of the dialog (C or D) and its variant for these choices. */
async function templateOfClaim(choices: ClaimChoices): Promise<{
  templateId: string;
  variantId: string | null;
}> {
  const stage = claimStageOf(choices);
  const template = (await readTemplates("CLAIMS")).find(
    ({ id }) => id === choices.template,
  );
  const variant = template?.variants.find(
    ({ claim }) =>
      claim?.stage === stage &&
      (claim.resolution === null || claim.resolution === choices.resolution),
  );
  return { templateId: choices.template, variantId: variant?.id ?? null };
}
