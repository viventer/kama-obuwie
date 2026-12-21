import "server-only";

import {
  type AllegroIssue,
  type AllegroIssueMessage,
  fetchIssueChat,
  issueAttachmentId,
} from "@/integrations/allegro/issues";
import {
  type AllegroMessage,
  fetchThreadMessages,
} from "@/integrations/allegro/messaging";
import { getAllegroEnv } from "@/server/env";
import { AppError } from "@/server/errors";
import type { ThreadAttachment, ThreadMessage } from "../types";

// Reads conversations from Allegro. The text goes to the page and to the input of AI, never to our database or logs.

/** A conversation is one or two pages. The limit only stops an endless loop. */
const MAX_PAGES = 50;

export type Conversation = {
  /** Oldest first. */
  messages: ThreadMessage[];
  /** Entries that could not be read and are missing here. */
  unreadable: number;
};

/** `raw`: the same messages as Allegro gives them. AppError EXTERNAL when Allegro does not answer. */
export async function readMessagingConversation(
  allegroId: string,
): Promise<Conversation & { raw: AllegroMessage[] }> {
  const raw: AllegroMessage[] = [];
  let unreadable = 0;
  let pageId: string | undefined;
  for (let page = 0; page < MAX_PAGES; page += 1) {
    const answer = await fetchThreadMessages(allegroId, pageId);
    raw.push(...answer.items);
    unreadable += answer.unreadable;
    if (!answer.nextPageId) {
      const sorted = sortedOnce(raw);
      return {
        messages: sorted.map(toMessage),
        raw: sorted,
        unreadable,
      };
    }
    pageId = answer.nextPageId;
  }
  throw tooLong();
}

/** With the first message and the files of the issue, which the chat may or may not repeat. */
export async function readIssueConversation(
  issue: AllegroIssue,
): Promise<Conversation> {
  const raw: AllegroIssueMessage[] = [];
  let unreadable = 0;
  for (let page = 0; page < MAX_PAGES; page += 1) {
    // The offset counts also the entries that could not be read.
    const answer = await fetchIssueChat(issue.id, raw.length + unreadable);
    raw.push(...answer.items);
    unreadable += answer.unreadable;
    if (answer.isLast) {
      const sorted = sortedOnce(withOpening(issue, raw));
      return { messages: sorted.map(toMessage), unreadable };
    }
  }
  throw tooLong();
}

const tooLong = () =>
  new AppError("EXTERNAL", "Rozmowa jest za długa. Otwórz ją w Allegro.");

/** Pages may overlap when a message comes between two reads. */
const sortedOnce = <M extends { id: string; createdAt: string }>(
  messages: M[],
): M[] =>
  [...new Map(messages.map((message) => [message.id, message])).values()].sort(
    (a, b) => Date.parse(a.createdAt) - Date.parse(b.createdAt),
  );

function withOpening(
  issue: AllegroIssue,
  chat: AllegroIssueMessage[],
): AllegroIssueMessage[] {
  const initial = issue.chat?.initialMessage;
  const known = chat.find(
    ({ id, text, createdAt }) =>
      id === initial?.id ||
      (!initial?.id &&
        text === initial?.text &&
        createdAt === initial?.createdAt),
  );
  const opening: AllegroIssueMessage = known ?? {
    id: initial?.id ?? `opening-${issue.id}`,
    text: initial?.text ?? issue.description,
    createdAt: initial?.createdAt ?? issue.openedDate,
    author: initial?.author ?? { role: "BUYER", login: issue.buyer.login },
    attachments: initial?.attachments,
  };
  const others = chat.filter((message) => message !== known);
  const shown = new Set(
    [opening, ...others].flatMap(({ attachments }) =>
      (attachments ?? []).map(({ url }) => url),
    ),
  );
  const files = [
    ...(opening.attachments ?? []),
    ...(issue.attachments ?? []).filter(({ url }) => !shown.has(url)),
  ];
  // Nothing to add to the chat. An empty chat keeps the opening: a claim with a due date must not vanish.
  return !known &&
    !initial &&
    !opening.text &&
    files.length === 0 &&
    chat.length > 0
    ? chat
    : [{ ...opening, attachments: files }, ...others];
}

const toMessage = (
  message: AllegroMessage | AllegroIssueMessage,
): ThreadMessage => ({
  id: message.id,
  from: sideOf(message.author),
  at: isoTime(message.createdAt),
  text: message.text ?? "",
  attachments: (message.attachments ?? []).map(toAttachment),
});

/** AppError, so a date that cannot be read is one unreadable thread and no wrong order. */
export function isoTime(value: string): string {
  const time = Date.parse(value);
  if (Number.isNaN(time))
    throw new AppError("EXTERNAL", "Nieczytelna data w odpowiedzi Allegro.");
  return new Date(time).toISOString();
}

export const isOurLogin = (login: string | null | undefined): boolean =>
  login?.toLowerCase() === getAllegroEnv().AL1_LOGIN.toLowerCase();

/** The role USER does not say which side it is, so the login decides first. */
function sideOf({
  role,
  login,
}: AllegroMessage["author"]): ThreadMessage["from"] {
  if (isOurLogin(login) || role === "SELLER") return "US";
  return role === "BUYER" || role === "USER" ? "BUYER" : "ALLEGRO";
}

type AllegroAttachment = NonNullable<
  AllegroMessage["attachments"] | AllegroIssueMessage["attachments"]
>[number];

function toAttachment(file: AllegroAttachment): ThreadAttachment {
  const name = file.fileName ?? "plik";
  // Without a status it is a file of an issue: Allegro says nothing about its safety.
  const id =
    "url" in file
      ? issueAttachmentId(file.url ?? "")
      : "id" in file && (!file.status || file.status === "SAFE")
        ? (file.id ?? null)
        : null;
  return { id, name, kind: kindOf(name) };
}

const kindOf = (name: string): ThreadAttachment["kind"] =>
  /\.(jpe?g|png|gif|bmp|webp)$/i.test(name)
    ? "IMAGE"
    : /\.pdf$/i.test(name)
      ? "PDF"
      : "OTHER";

/** The last message of the buyer or ours. An entry of Allegro counts only when neither has written. */
export const lastOfSides = (
  messages: ThreadMessage[],
): ThreadMessage | undefined =>
  messages.findLast(({ from }) => from !== "ALLEGRO") ?? messages.at(-1);
