"use client";

import { ChevronDown } from "lucide-react";
import { useState } from "react";
import { cn } from "@/lib/utils";
import type { ThreadMessage } from "@/modules/customer-service/types";
import AttachmentLink from "./AttachmentLink";
import { clock, dayOf, daysBetween, shortDate } from "./format";
import { FOCUS_RING } from "./styles";

const AUTHORS = { BUYER: "Kupujący", US: "My", ALLEGRO: "Allegro" } as const;
const SHOWN_AT_FIRST = 2;

function sentAt(iso: string, now: string): string {
  const ago = daysBetween(dayOf(iso), dayOf(now));
  const time = clock(iso);
  return ago === 0
    ? `dziś ${time}`
    : ago === 1
      ? `wczoraj ${time}`
      : `${shortDate(iso)} ${time}`;
}

/**
 * The conversation read from Allegro. The text of a buyer is text: it is drawn as a text node, so nothing in it is
 * markup, and links in it are not made clickable.
 */
export default function Conversation({
  threadId,
  messages,
  newIds,
  showAll,
  now,
}: {
  threadId: string;
  messages: ThreadMessage[];
  /** Messages that came while the page was open: marked "nowa". */
  newIds: ReadonlySet<string>;
  showAll: boolean;
  now: string;
}) {
  const [isExpanded, setIsExpanded] = useState(showAll);
  const hidden = isExpanded ? 0 : Math.max(0, messages.length - SHOWN_AT_FIRST);
  return (
    <section aria-label="Rozmowa" className="flex flex-col gap-2">
      {hidden > 0 && (
        <button
          type="button"
          onClick={() => setIsExpanded(true)}
          className={`inline-flex items-center gap-1 self-start rounded-xs text-[0.8125rem] text-muted-foreground underline underline-offset-[3px] ${FOCUS_RING}`}
        >
          <ChevronDown aria-hidden className="size-4" />
          Pokaż wcześniejsze ({hidden})
        </button>
      )}
      {messages.slice(hidden).map((message) => (
        <div
          key={message.id}
          className={cn(
            "max-w-[88%] whitespace-pre-line rounded-md px-3 py-2 text-sm leading-[1.3rem]",
            message.from === "BUYER" && "self-start bg-foreground/10",
            message.from === "US" && "self-end bg-primary/40",
            message.from === "ALLEGRO" &&
              "max-w-full self-center border border-dashed bg-transparent text-[0.8125rem] text-muted-foreground",
            newIds.has(message.id) &&
              "outline-2 outline-[#7fb2d9] [@media(prefers-color-scheme:light)]:outline-[#2e5e90]",
          )}
        >
          <span className="mb-0.5 block whitespace-normal text-xs leading-4 text-muted-foreground">
            {AUTHORS[message.from]} · {sentAt(message.at, now)}
            {newIds.has(message.id) ? " · nowa" : ""}
          </span>
          {message.text}
          {message.attachments.length > 0 && (
            <span className="mt-1.5 flex flex-wrap gap-1.5 whitespace-normal">
              {message.attachments.map((attachment) => (
                <AttachmentLink
                  key={`${attachment.id ?? ""}${attachment.name}`}
                  threadId={threadId}
                  attachment={attachment}
                />
              ))}
            </span>
          )}
        </div>
      ))}
    </section>
  );
}
