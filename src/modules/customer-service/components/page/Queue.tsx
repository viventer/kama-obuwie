import {
  Bell,
  CircleAlert,
  CircleCheck,
  CircleHelp,
  Clock,
  ListChecks,
  LoaderCircle,
  Sparkles,
  TriangleAlert,
  User,
} from "lucide-react";
import Link from "next/link";
import type { ReactNode } from "react";
import { Input } from "@/components/admin/ui/input";
import { cn } from "@/lib/utils";
import type { ClaimSort, ListFilter } from "@/modules/customer-service/schemas";
import type {
  ThreadListView,
  ThreadRow,
} from "@/modules/customer-service/types";
import {
  dayOf,
  daysBetween,
  shortDate,
  shortName,
  untilDay,
  weekdayDate,
  when,
} from "./format";
import SortSelect from "./SortSelect";
import { BAD, FOCUS_RING, GOOD } from "./styles";

export type QueueLinks = {
  thread: (threadId: string) => string;
  filter: (filter: ListFilter) => string;
  sort: Record<ClaimSort, string>;
  /** The address the search form goes to, and what it has to keep. */
  search: { action: string; hidden: Record<string, string> };
};

const FILTERS: Record<ListFilter, string> = {
  open: "W toku",
  closed: "Zakończone",
  all: "Wszystkie",
};

const STATE_NAMES = {
  TO_REPLY: "Do odpowiedzi",
  REMINDER: "Przypomnienie",
  RESOLVED: "Rozwiązane",
  NO_REPLY_NEEDED: "Nie wymaga odpowiedzi",
  CLOSED: "Zakończone",
} as const;

function Mark({
  icon,
  tone,
  children,
}: {
  icon: ReactNode;
  tone?: "bad" | "good" | "blue";
  children: ReactNode;
}) {
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1 text-xs [&_svg]:size-3.5",
        tone === "bad" && BAD,
        tone === "good" && GOOD,
        tone === "blue" &&
          "text-[#7fb2d9] [@media(prefers-color-scheme:light)]:text-[#2e5e90]",
        !tone && "text-muted-foreground",
      )}
    >
      {icon}
      {children}
    </span>
  );
}

function ProposalMark({ row }: { row: ThreadRow }) {
  const { proposal } = row;
  if (
    !proposal ||
    row.lastMessageFrom !== "BUYER" ||
    (row.state !== "TO_REPLY" && row.state !== "REMINDER")
  )
    return null;
  switch (proposal.status) {
    case "READY":
      return (
        <Mark tone="blue" icon={<Sparkles aria-hidden />}>
          {proposal.hasTemplate ? "Propozycja" : "Propozycja bez szablonu"}
        </Mark>
      );
    case "QUESTIONS":
      return (
        <Mark tone="blue" icon={<CircleHelp aria-hidden />}>
          Pytania AI
        </Mark>
      );
    case "VARIANT_CHOICE":
      return (
        <Mark tone="blue" icon={<ListChecks aria-hidden />}>
          Wybierz wariant
        </Mark>
      );
    case "GENERATING":
      return <Mark icon={<LoaderCircle aria-hidden />}>AI przygotowuje</Mark>;
    case "ERROR":
      return <Mark icon={<CircleAlert aria-hidden />}>Błąd AI</Mark>;
    case "LIMIT":
      return <Mark icon={<CircleAlert aria-hidden />}>Limit AI</Mark>;
  }
}

function Marks({ row, now }: { row: ThreadRow; now: string }) {
  const { claim } = row;
  const today = dayOf(now);
  return (
    <span className="mt-1 flex flex-wrap gap-x-2.5 gap-y-0.5">
      {claim?.isUnfinished ? (
        <Mark tone="bad" icon={<CircleAlert aria-hidden />}>
          Uznanie niedokończone
        </Mark>
      ) : (
        row.isUnmarked && (
          <Mark tone="bad" icon={<TriangleAlert aria-hidden />}>
            Bez oznaczenia
          </Mark>
        )
      )}
      {row.state === "REMINDER" && row.reminder && (
        <Mark
          tone={row.reminder.isDue ? "blue" : undefined}
          icon={<Bell aria-hidden />}
        >
          Przypomnienie{" "}
          {row.reminder.isDue ? "dziś" : weekdayDate(row.reminder.day)}
        </Mark>
      )}
      {(row.state === "RESOLVED" ||
        row.state === "NO_REPLY_NEEDED" ||
        row.state === "CLOSED") && (
        <Mark icon={<CircleCheck aria-hidden />}>{STATE_NAMES[row.state]}</Mark>
      )}
      {row.firstReplyDueAt && (
        <Mark
          tone={dayOf(row.firstReplyDueAt) <= today ? "bad" : undefined}
          icon={<Clock aria-hidden />}
        >
          Odpowiedź do {when(row.firstReplyDueAt, now)}
        </Mark>
      )}
      {claim?.decision === "ACCEPTED" ? (
        <Mark tone="good" icon={<CircleCheck aria-hidden />}>
          Uznana{claim.decidedAt ? ` ${shortDate(claim.decidedAt)}` : ""}
        </Mark>
      ) : (
        claim?.decisionDueAt &&
        claim.decision === "NONE" &&
        row.state !== "CLOSED" && (
          <Mark
            tone={claim.isUrgent ? "bad" : undefined}
            icon={
              claim.isUrgent ? (
                <TriangleAlert aria-hidden />
              ) : (
                <Clock aria-hidden />
              )
            }
          >
            Termin {shortDate(claim.decisionDueAt)},{" "}
            {untilDay(dayOf(claim.decisionDueAt), now)}
          </Mark>
        )
      )}
      <ProposalMark row={row} />
      {row.openedBy && (
        <Mark icon={<User aria-hidden />}>{row.openedBy} ma otwarty</Mark>
      )}
    </span>
  );
}

function DeadlineBar({ row, now }: { row: ThreadRow; now: string }) {
  const { claim } = row;
  if (!claim) return null;
  const isEnded = claim.decision !== "NONE" || row.state === "CLOSED";
  const percent = isEnded
    ? 100
    : Math.max(
        0,
        Math.min(
          100,
          (daysBetween(dayOf(claim.filedAt), dayOf(now)) / 14) * 100,
        ),
      );
  return (
    <span
      aria-hidden
      className="mt-1.5 block h-1 overflow-hidden rounded-full bg-foreground/15"
    >
      <span
        className={cn(
          "block h-full",
          isEnded
            ? "bg-foreground/40"
            : claim.isUrgent
              ? "bg-destructive"
              : "bg-foreground/60",
        )}
        style={{ width: `${percent}%` }}
      />
    </span>
  );
}

function QueueRow({
  row,
  isOpen,
  href,
  now,
}: {
  row: ThreadRow;
  isOpen: boolean;
  href: string;
  now: string;
}) {
  const meta = [
    row.orderNumber ? `zam. ${row.orderNumber}` : null,
    row.offerName ? shortName(row.offerName) : null,
  ]
    .filter(Boolean)
    .join(" · ");
  return (
    <li>
      <Link
        href={href}
        aria-current={isOpen ? "true" : undefined}
        className={cn(
          "block rounded-xs border px-3 py-2 text-sm hover:bg-foreground/10",
          isOpen && "border-foreground/60 bg-foreground/10",
          row.isPostponed && "opacity-60",
          FOCUS_RING,
        )}
      >
        <span className="flex items-baseline justify-between gap-2">
          <b className="truncate">{row.buyerLogin}</b>
          <span className="shrink-0 text-xs text-muted-foreground">
            {row.claim
              ? `złożona ${shortDate(row.claim.filedAt)}`
              : when(row.lastMessageAt, now)}
          </span>
        </span>
        <span className="block truncate">{row.topic}</span>
        {meta && (
          <span className="block truncate text-xs text-muted-foreground">
            {meta}
          </span>
        )}
        <Marks row={row} now={now} />
        <DeadlineBar row={row} now={now} />
      </Link>
    </li>
  );
}

/** The queue of the tab: filters, search, the order of claims and the rows. Plain links, so it needs no state. */
export default function Queue({
  tab,
  list,
  filter,
  sort,
  q,
  links,
  now,
}: {
  tab: ThreadRow["tab"];
  list: ThreadListView;
  filter: ListFilter;
  sort: ClaimSort;
  q: string;
  links: QueueLinks;
  now: string;
}) {
  const isSearching = q.trim() !== "";
  const info = isSearching
    ? "Szukasz we wszystkich z 90 dni"
    : tab === "CLAIMS"
      ? sort === "due"
        ? "Najbliższy termin na górze"
        : "Od daty złożenia, najnowsze"
      : filter === "open"
        ? "Kolejka: od najdłużej czekającej"
        : "Od najnowszej, 90 dni";
  return (
    <aside aria-label="Sprawy" className="flex min-w-0 flex-col gap-2">
      <nav aria-label="Filtr" className="flex gap-1">
        {(Object.keys(FILTERS) as ListFilter[]).map((key) => {
          const isOn = filter === key && !isSearching;
          return (
            <Link
              key={key}
              href={links.filter(key)}
              aria-current={isOn ? "true" : undefined}
              className={cn(
                "inline-flex h-8 flex-1 items-center justify-center rounded-xs border px-2 text-[0.8125rem] hover:bg-foreground/10",
                isOn && "bg-foreground/15 font-medium",
                FOCUS_RING,
              )}
            >
              {FILTERS[key]}
              {key === "open" ? ` (${list.counts[tab].count})` : ""}
            </Link>
          );
        })}
      </nav>
      <search>
        <form action={links.search.action} method="get">
          {Object.entries(links.search.hidden).map(([name, value]) => (
            <input key={name} type="hidden" name={name} value={value} />
          ))}
          <label htmlFor="queue-search" className="sr-only">
            Szukaj po loginie albo numerze zamówienia
          </label>
          <Input
            id="queue-search"
            type="search"
            name="q"
            defaultValue={q}
            placeholder="Login albo nr zamówienia"
          />
        </form>
      </search>
      {tab === "CLAIMS" && <SortSelect value={sort} hrefs={links.sort} />}
      <p className="flex justify-between text-xs text-muted-foreground">
        <span>{info}</span>
        <span>{list.rows.length}</span>
      </p>
      <ul className="flex list-none flex-col gap-1.5">
        {list.rows.length === 0 ? (
          <li className="px-1 py-3 text-sm text-muted-foreground">
            {isSearching
              ? `Nic nie pasuje do „${q}”. Szukamy w loginach i numerach zamówień z 90 dni.`
              : "Nic tu nie ma."}
          </li>
        ) : (
          list.rows.map((row) => (
            <QueueRow
              key={row.id}
              row={row}
              isOpen={row.id === list.selectedId}
              href={links.thread(row.id)}
              now={now}
            />
          ))
        )}
      </ul>
    </aside>
  );
}
