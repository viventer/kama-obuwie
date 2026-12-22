import "server-only";

import {
  fetchIssue,
  sendIssueMessage,
  uploadIssueAttachment,
} from "@/integrations/allegro/issues";
import {
  sendThreadMessage,
  uploadMessageAttachment,
} from "@/integrations/allegro/messaging";
import type { Actor } from "@/server/auth/permissions";
import { AppError } from "@/server/errors";
import type { CustomerThread, SendMessage } from "../schemas";
import type { SendMessageResult, ThreadMessage } from "../types";
import {
  isoTime,
  readIssueConversation,
  readMessagingConversation,
} from "./conversation";
import {
  afterOurMessage,
  checkText,
  oneAtATime,
  type PersonActor,
  recordSending,
  requirePerson,
  type SentMessage,
  saveAfterSending,
  sendOnce,
  templateOf,
  unknownOutcome,
  whatIsNewer,
} from "./outgoing";
import { isEnded } from "./state";
import { refreshSummaryAfterChange } from "./summary";
import { readThread } from "./threads";

/**
 * Sends a message. First reads what came after `lastSeenMessageId`: our own message with the same text means that an
 * earlier try arrived, so nothing is sent again (K9); any other new message of the buyer or ours gives NEW_MESSAGE. A
 * `proposal` whose key is not of this thread (`isSubjectKeyOf`) is AppError INVALID; that of an older message is fine.
 * After the sending: the state of the thread, `replyLog` (K14), `markProposalAccepted` (K24) and "read" in Allegro.
 * A failure of the acceptance is only logged, the others are warnings.
 *
 * Messages end as RESOLVED, discussions and claims stay TO_REPLY until somebody marks them (K8).
 */
export async function sendMessage(
  actor: Actor,
  input: SendMessage,
): Promise<SendMessageResult> {
  const person = requirePerson(actor);
  const thread = await readThread(input.threadId);
  checkText(thread, input.text, input.proposal);
  if (isEnded(thread.allegroStatus))
    throw new AppError("CONFLICT", "Ta sprawa jest już zamknięta w Allegro.");
  if (
    input.kind === "END_REQUEST" &&
    (thread.source !== "ISSUES" || thread.tab !== "DISPUTES")
  )
    throw new AppError(
      "INVALID",
      "O zakończenie można poprosić tylko w starszej dyskusji.",
    );
  return oneAtATime(input.threadId, () => send(person, thread, input));
}

async function send(
  actor: PersonActor,
  thread: CustomerThread,
  {
    threadId,
    kind,
    text,
    attachments,
    proposal,
    lastSeenMessageId,
  }: SendMessage,
): Promise<SendMessageResult> {
  const newerNow = async () =>
    whatIsNewer(await readConversation(thread), lastSeenMessageId, text);
  const newer = await newerNow();
  if (newer.status === "NEW_MESSAGE") return newer;

  let sent: SentMessage | null;
  // The thread already knows the message: the second of two clicks, or the sync came first. What a person changed since
  // stays; the statistics count once anyway.
  let isKnown = false;
  if (newer.status === "ARRIVED") {
    sent = newer.message;
    isKnown = (await readThread(threadId)).lastMessageId === sent.id;
  } else {
    // A file without a message reaches nobody, so a failure here leaves nothing behind.
    const files = await upload(thread, attachments);
    sent = await sendOnce(
      () => post(thread, kind, text, files),
      () => newerNow().then(arrivedOf),
    );
    if (!sent) return unknownOutcome();
  }

  const message = sent;
  const warnings = isKnown
    ? []
    : await saveAfterSending(threadId, (current) =>
        afterOurMessage(current, message),
      );
  warnings.push(
    ...(await recordSending(actor, threadId, thread, sent.id, proposal, () =>
      templateOf(actor, thread, proposal),
    )),
  );
  await refreshSummaryAfterChange();
  return { status: "SENT", sentAt: sent.at, warnings };
}

const arrivedOf = (
  newer: ReturnType<typeof whatIsNewer>,
): ThreadMessage | null => (newer.status === "ARRIVED" ? newer.message : null);

const readConversation = async ({ source, allegroId }: CustomerThread) =>
  source === "MESSAGING"
    ? readMessagingConversation(allegroId)
    : readIssueConversation(await fetchIssue(allegroId));

async function post(
  { source, allegroId }: CustomerThread,
  kind: SendMessage["kind"],
  text: string,
  attachmentIds: string[],
): Promise<SentMessage> {
  if (source === "MESSAGING") {
    const { id, createdAt } = await sendThreadMessage(allegroId, {
      text,
      attachmentIds,
    });
    return { id, at: isoTime(createdAt) };
  }
  const id = await sendIssueMessage(allegroId, {
    type: kind === "END_REQUEST" ? "END_REQUEST" : "REGULAR",
    text,
    attachmentIds,
  });
  return { id, at: new Date().toISOString() };
}

/** One after another: Allegro takes one write per second for a user. */
export async function upload(
  { source }: Pick<CustomerThread, "source">,
  files: File[],
): Promise<string[]> {
  const send =
    source === "MESSAGING" ? uploadMessageAttachment : uploadIssueAttachment;
  const ids: string[] = [];
  for (const file of files)
    ids.push(
      await send({
        name: file.name,
        mimeType: file.type,
        content: new Uint8Array(await file.arrayBuffer()),
      }),
    );
  return ids;
}
