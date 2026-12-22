import "server-only";

import {
  fetchIssue,
  fetchIssueAttachment,
} from "@/integrations/allegro/issues";
import { fetchMessageAttachment } from "@/integrations/allegro/messaging";
import { getPolandDateString } from "@/lib/datetime";
import { getOrdersByAllegroIds } from "@/modules/orders/server/queries";
import { type Actor, authorize } from "@/server/auth/permissions";
import { AppError } from "@/server/errors";
import { replySubjectKey } from "../proposalKeys";
import type {
  CustomerThread,
  PageQuery,
  ReadAttachment,
  ThreadTab,
} from "../schemas";
import type {
  AttachmentFile,
  IndicatorView,
  ThreadListView,
  ThreadRow,
  ThreadView,
} from "../types";
import { readPageContext } from "./context";
import {
  readIssueConversation,
  readMessagingConversation,
} from "./conversation";
import { allegroStatusLabel, reasonLabel, topicOf } from "./labels";
import { readOfferLinks } from "./offer-context";
import { shortOrderNumber } from "./order-context";
import { personFor, readOpenedBy } from "./people";
import {
  compareAll,
  compareOpen,
  countTabs,
  firstReplyDueAt,
  isOpen,
  isPostponed,
  isUnfinished,
  reminderDay,
  type SavedThread,
} from "./queue";
import { salutationOf } from "./salutation";
import { isEnded, isUrgentClaim } from "./state";
import { readIndicator, readSyncState } from "./summary";
import { readOpenThreads, readTabThreads, readThread } from "./threads";

export { getReplyVersions } from "./proposals";
export { getReplyTemplates } from "./templates";

const NO_COUNTS = {
  MESSAGES: { count: 0, isUrgent: false },
  DISPUTES: { count: 0, isUrgent: false },
  CLAIMS: { count: 0, isUrgent: false },
};

/** Only from our data, so it works also when Allegro does not answer. */
export async function getThreadList(
  actor: Actor,
  tab: ThreadTab,
  { thread: selected, filter, q, sort }: PageQuery,
): Promise<ThreadListView> {
  authorize(actor, "panel.access");
  const now = new Date();
  const { hasScope, ...sync } = await readSyncState(now);
  if (!hasScope)
    return {
      access: "NO_SCOPE",
      sync,
      counts: NO_COUNTS,
      rows: [],
      selectedId: null,
      nextOpen: null,
    };

  const open = await readOpenThreads();
  const waiting = open
    .filter((thread) => thread.tab === tab)
    .sort(compareOpen(sort, now));
  const shown =
    filter === "open" && !q
      ? waiting
      : (await readTabThreads(tab))
          .filter((thread) =>
            q ? matches(thread, q) : filter === "all" || !isOpen(thread),
          )
          .sort(compareAll(sort));

  const selectedId = selected ?? shown[0]?.id ?? null;
  const next = waiting.find(
    (thread) => thread.id !== selectedId && !isPostponed(thread, now),
  );
  return {
    access: "OK",
    sync,
    counts: countTabs(open, now),
    rows: await toRows(actor, shown, now),
    selectedId,
    nextOpen: next
      ? { id: next.id, buyerLogin: next.buyerLogin, topic: topicOf(next) }
      : null,
  };
}

const matches = (
  { buyerLogin, allegroOrderId }: CustomerThread,
  q: string,
): boolean => {
  const wanted = q.toLowerCase();
  return (
    buyerLogin.toLowerCase().includes(wanted) ||
    (allegroOrderId?.toLowerCase().startsWith(wanted) ?? false)
  );
};

/** With the names of the offers and the people, which are read once for all rows. */
async function toRows(
  actor: Actor,
  threads: SavedThread[],
  now: Date,
): Promise<ThreadRow[]> {
  const [offerNames, openedBy] = await Promise.all([
    readOfferNames(actor, threads),
    readOpenedBy(
      actor,
      threads.map(({ id }) => id),
    ),
  ]);
  return threads.map((thread) =>
    toRow(thread, now, {
      offerName: offerNames.get(thread.id) ?? null,
      openedBy: openedBy.get(thread.id) ?? null,
    }),
  );
}

/** Thread id → the name of the offer: from the order, else from the offers. */
async function readOfferNames(
  actor: Actor,
  threads: SavedThread[],
): Promise<Map<string, string>> {
  const orderIds = [
    ...new Set(threads.flatMap(({ allegroOrderId }) => allegroOrderId ?? [])),
  ];
  const orders = new Map(
    (await getOrdersByAllegroIds(actor, orderIds)).map((order) => [
      order.allegroId,
      order,
    ]),
  );
  const names = new Map<string, string>();
  for (const { id, allegroOrderId, allegroOfferId } of threads) {
    const lines = orders.get(allegroOrderId)?.lineItems ?? [];
    const line = allegroOfferId
      ? lines.find(({ offer }) => offer.allegroId === allegroOfferId)
      : lines[0];
    if (line?.offer.name) names.set(id, line.offer.name);
  }
  const missing = threads.filter(
    ({ id, allegroOfferId }) => allegroOfferId && !names.has(id),
  );
  if (missing.length === 0) return names;
  const links = await readOfferLinks(actor);
  for (const { id, allegroOfferId } of missing) {
    const link = links.get(allegroOfferId ?? "");
    if (link) names.set(id, link.name);
  }
  return names;
}

function toRow(
  thread: SavedThread,
  now: Date,
  names: Pick<ThreadRow, "offerName" | "openedBy">,
): ThreadRow {
  const { tab, state, lastMessageFrom, proposal } = thread;
  const day = reminderDay(thread);
  return {
    id: thread.id,
    tab,
    source: thread.source,
    buyerLogin: thread.buyerLogin,
    topic: topicOf(thread),
    orderNumber: shortOrderNumber(thread.allegroOrderId),
    lastMessageAt: thread.lastMessageAt,
    lastMessageFrom,
    state,
    reminder: day ? { day, isDue: day <= getPolandDateString(now) } : null,
    isPostponed: isPostponed(thread, now),
    isUnmarked:
      tab !== "MESSAGES" &&
      state === "TO_REPLY" &&
      lastMessageFrom === "SELLER",
    firstReplyDueAt: firstReplyDueAt(thread),
    proposal:
      proposal && lastMessageFrom === "BUYER"
        ? {
            status: proposal.status,
            hasTemplate: proposal.templateId !== null,
          }
        : null,
    claim: tab === "CLAIMS" ? toClaimRow(thread, now) : null,
    ...names,
  };
}

const toClaimRow = (thread: CustomerThread, now: Date): ThreadRow["claim"] => ({
  filedAt: thread.firstBuyerMessageAt,
  decisionDueAt: thread.decisionDueDate,
  decision:
    thread.allegroStatus === "CLAIM_ACCEPTED"
      ? "ACCEPTED"
      : thread.allegroStatus === "CLAIM_REJECTED"
        ? "REJECTED"
        : "NONE",
  decidedAt: thread.claimProgress?.decidedAt ?? null,
  isUrgent: isUrgentClaim(thread, now),
  isUnfinished: isUnfinished(thread),
});

/**
 * The open thread with the conversation read from Allegro now. Allegro that does not answer is
 * `conversation.status: "UNAVAILABLE"`, not an error. The page then reads `getProposals` with `replySubjectKey` and
 * `getReplyVersions` with the versions.
 */
export async function getThread(
  actor: Actor,
  threadId: string,
): Promise<ThreadView> {
  authorize(actor, "panel.access");
  const context = await readPageContext(threadId);
  const { thread, messages, offer, order, claim, buyerFirstName } = context;
  const [openedBy, noteBy] = await Promise.all([
    readOpenedBy(actor, [threadId]),
    thread.note && personFor(actor, thread.note.by),
  ]);
  const line = order?.items[0];
  const isRunningDiscussion =
    thread.source === "ISSUES" && thread.allegroStatus === "DISPUTE_ONGOING";
  return {
    row: toRow({ ...thread, id: threadId }, new Date(), {
      offerName: offer?.name ?? line?.name ?? null,
      openedBy: openedBy.get(threadId) ?? null,
    }),
    reason: reasonLabel(thread.reason),
    allegroStatus: allegroStatusLabel(thread.allegroStatus),
    note:
      thread.note && noteBy
        ? { text: thread.note.text, by: noteBy, at: thread.note.at }
        : null,
    conversation: messages
      ? {
          status: "OK",
          messages,
          lastMessageId: messages[messages.length - 1].id,
        }
      : { status: "UNAVAILABLE" },
    offer,
    order,
    claim,
    replySubjectKey:
      thread.lastMessageFrom === "BUYER"
        ? replySubjectKey(thread, thread.lastMessageId)
        : null,
    answers:
      thread.answers?.items.map(({ question, answer }) => ({
        question,
        answer,
      })) ?? null,
    salutation: salutationOf(
      (messages ?? []).flatMap(({ from, text }) =>
        from === "BUYER" ? text : [],
      ),
      buyerFirstName,
    ),
    canRequestEnd: isRunningDiscussion && context.takesMessages,
    canSend:
      messages !== null &&
      !isEnded(thread.allegroStatus) &&
      context.takesMessages,
  };
}

/** For the tile on every page of the panel: one read of Redis. */
export async function getIndicator(actor: Actor): Promise<IndicatorView> {
  authorize(actor, "panel.access");
  const { summary, sync } = await readIndicator(new Date());
  return {
    total: summary?.total ?? 0,
    urgentClaims: summary?.urgentClaims ?? 0,
    preview: summary?.preview ?? [],
    sync,
  };
}

/** A photo or a PDF of the conversation. Refuses an id that is not in the conversation of this thread. */
export async function readAttachment(
  actor: Actor,
  { threadId, attachmentId }: ReadAttachment,
): Promise<AttachmentFile> {
  authorize(actor, "panel.access");
  const { source, allegroId } = await readThread(threadId);
  const { messages } =
    source === "MESSAGING"
      ? await readMessagingConversation(allegroId)
      : await readIssueConversation(await fetchIssue(allegroId));
  const file = messages
    .flatMap(({ attachments }) => attachments)
    .find(({ id }) => id === attachmentId);
  if (!file)
    throw new AppError("NOT_FOUND", "Nie ma takiego pliku w tej rozmowie.");
  const content = new Uint8Array(
    source === "MESSAGING"
      ? await fetchMessageAttachment(attachmentId)
      : await fetchIssueAttachment(attachmentId),
  );
  return { name: file.name, mimeType: mimeTypeOf(content), content };
}

/** From the content: the name and the type come from a stranger, and the browser opens the file. */
function mimeTypeOf(content: Uint8Array): string {
  const start = String.fromCharCode(...content.subarray(0, 12));
  if (start.startsWith("%PDF-")) return "application/pdf";
  if (start.startsWith("\xff\xd8\xff")) return "image/jpeg";
  if (start.startsWith("\x89PNG")) return "image/png";
  if (start.startsWith("GIF8")) return "image/gif";
  if (start.startsWith("BM")) return "image/bmp";
  if (start.startsWith("II*\0") || start.startsWith("MM\0*"))
    return "image/tiff";
  if (start.startsWith("RIFF") && start.endsWith("WEBP")) return "image/webp";
  return "application/octet-stream";
}
