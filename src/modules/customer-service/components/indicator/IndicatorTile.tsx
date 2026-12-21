"use client";

import {
  ArrowRight,
  Bell,
  CircleAlert,
  Clock,
  CloudOff,
  MessageSquare,
} from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { Button } from "@/components/admin/ui/button";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/admin/ui/popover";
import type {
  IndicatorItem,
  IndicatorView,
} from "@/modules/customer-service/types";
import {
  allHref,
  itemHref,
  itemReason,
  itemTitle,
  type TileState,
  tileDescription,
} from "./rules";
import { clockOf, daysFrom, whenOf } from "./time";

const REASON_ICONS = {
  urgent: (
    <CircleAlert aria-hidden className="mt-0.5 size-4 text-destructive" />
  ),
  deadline: <Clock aria-hidden className="mt-0.5 size-4" />,
  reminder: <Bell aria-hidden className="mt-0.5 size-4" />,
  waiting: (
    <MessageSquare
      aria-hidden
      className="mt-0.5 size-4 text-muted-foreground"
    />
  ),
} as const;

function PreviewEntry({
  item,
  now,
  onNavigate,
}: {
  item: IndicatorItem;
  now: number;
  onNavigate: () => void;
}) {
  const reason = itemReason(item, now);
  return (
    <li>
      <Link
        href={itemHref(item)}
        onClick={onNavigate}
        className="flex items-start gap-2.5 rounded-xs p-2 text-sm hover:bg-foreground/10"
      >
        <span className="shrink-0">{REASON_ICONS[reason.kind]}</span>
        <span className="min-w-0 grow">
          <b className="font-medium">{itemTitle(item)}</b>
          <span className="block text-xs text-muted-foreground">
            {item.buyerLogin} ·{" "}
            <span
              className={reason.kind === "urgent" ? "text-destructive" : ""}
            >
              {reason.text}
            </span>
          </span>
        </span>
      </Link>
    </li>
  );
}

function StaleNotice({ view, now }: { view: IndicatorView; now: number }) {
  const at = view.sync.lastSuccessAt;
  const last = at
    ? ` Ostatnie udane pobranie ${daysFrom(now, at) === 0 ? `o ${clockOf(at)}` : whenOf(at, now)}.`
    : "";
  return (
    <p
      role="status"
      className="mx-1 mb-1.5 flex gap-2 rounded-xs border p-2 text-[0.8125rem]"
    >
      <CloudOff aria-hidden className="mt-0.5 size-4 shrink-0" />
      <span>
        <b className="font-medium">Brak aktualnych danych z Allegro.</b>
        {last} Liczby mogą być nieaktualne.
      </span>
    </p>
  );
}

/**
 * The tile "Obsługa klienta" and its preview (spec §3.2, mockup D "Wskaźnik"): the same shape as the tile of background
 * actions, the number of threads, the red "!" with the urgent claims and up to 6 threads as links. Takes the state and
 * the time, so the fixtures can draw it as well; `CustomerServiceIndicator` feeds it from the shared poll.
 */
export default function IndicatorTile({
  state,
  now,
  defaultOpen = false,
}: {
  state: TileState;
  now: number;
  /** Only the preview page opens the popover at once. */
  defaultOpen?: boolean;
}) {
  const [open, setOpen] = useState(defaultOpen);
  // The threads are chosen when the preview opens, so none moves from under the cursor while it is open.
  const [frozen, setFrozen] = useState<TileState>(state);
  const shown = open ? frozen : state;
  const view = shown.kind === "ready" ? shown.view : null;
  const description = tileDescription(state);

  const onOpenChange = (next: boolean) => {
    if (next) setFrozen(state);
    setOpen(next);
  };

  const ready = state.kind === "ready" ? state.view : null;
  const urgent = ready?.urgentClaims ?? 0;
  const stale = ready?.sync.isStale ?? false;
  const nothing = ready && !ready.total && !stale;

  return (
    <Popover open={open} onOpenChange={onOpenChange}>
      <PopoverTrigger asChild>
        <button
          type="button"
          aria-label={`Obsługa klienta, ${description}`}
          title={`Obsługa klienta, ${description}`}
          aria-haspopup="dialog"
          className={`flex min-h-11 w-12 flex-col items-center justify-center gap-1.5 rounded-xs border bg-background px-1 py-2 text-sm font-medium tabular-nums outline-none hover:bg-card focus-visible:ring-[3px] focus-visible:ring-ring/50 aria-expanded:bg-card ${urgent ? "border-destructive" : ""}`}
        >
          {state.kind === "unreadable" ? (
            <CloudOff aria-hidden className="size-5" />
          ) : !ready || nothing ? (
            <MessageSquare
              aria-hidden
              className="size-5 text-muted-foreground"
            />
          ) : (
            <>
              {ready.total ? (
                <span className="flex items-center gap-1">
                  <MessageSquare aria-hidden className="size-4" />
                  {ready.total}
                </span>
              ) : null}
              {urgent ? (
                <span className="flex items-center gap-1 text-destructive">
                  <CircleAlert aria-hidden className="size-4" />
                  {urgent}
                </span>
              ) : null}
              {stale ? <CloudOff aria-hidden className="size-4" /> : null}
            </>
          )}
        </button>
      </PopoverTrigger>
      <PopoverContent
        aria-label="Obsługa klienta"
        side="right"
        align="start"
        className="w-[26rem] max-w-[calc(100vw-5rem)] p-2"
      >
        <p className="px-2 pt-1 pb-1.5 text-sm font-medium">
          Obsługa klienta{view?.total ? ` · czeka ${view.total}` : ""}
        </p>
        {shown.kind === "ready" && shown.view.sync.isStale ? (
          <StaleNotice view={shown.view} now={now} />
        ) : null}
        {shown.kind === "ready" ? (
          shown.view.preview.length ? (
            <ul>
              {shown.view.preview.map((item) => (
                <PreviewEntry
                  key={item.threadId}
                  item={item}
                  now={now}
                  onNavigate={() => setOpen(false)}
                />
              ))}
            </ul>
          ) : (
            <p className="p-2 text-sm text-muted-foreground">
              Nic nie czeka. Nowe sprawy sprawdzamy co 15 minut (7:00–21:00).
            </p>
          )
        ) : (
          <p className="p-2 text-sm text-muted-foreground">
            {shown.kind === "loading"
              ? "Ładowanie."
              : "Nie udało się odczytać stanu obsługi klienta."}
          </p>
        )}
        <Button
          asChild
          variant="ghost"
          className="mt-1 px-2"
          onClick={() => setOpen(false)}
        >
          <Link href={view ? allHref(view) : allHref({ preview: [] })}>
            Wszystkie
            <ArrowRight />
          </Link>
        </Button>
      </PopoverContent>
    </Popover>
  );
}
