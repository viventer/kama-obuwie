"use client";

import {
  Activity,
  ArrowRight,
  CheckCheck,
  CircleAlert,
  CircleCheck,
  CircleStop,
  CloudOff,
  LoaderCircle,
  TriangleAlert,
} from "lucide-react";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover";
import { dayAndClock, itemNounOf } from "@/modules/background-actions/format";
import { useBackgroundActions } from "@/modules/background-actions/hooks/useBackgroundActions";
import type { ActionSummary } from "@/server/background-actions/types";
import { showCompletionToast } from "./CompletionToast";
import {
  ACTIONS_PAGE,
  actionHref,
  countActions,
  doneItems,
  finishedMine,
  onlyWarnings,
  pickPreview,
  progressLabel,
  progressPercent,
  stateLabel,
} from "./logic";

const STATE_ICONS = {
  failed: <CircleAlert aria-hidden className="size-5 text-destructive" />,
  running: (
    <LoaderCircle
      aria-hidden
      className="size-5 animate-spin text-primary motion-reduce:animate-none"
    />
  ),
  succeeded: <CircleCheck aria-hidden className="size-5 text-success" />,
  stopped: <CircleStop aria-hidden className="size-5 text-muted-foreground" />,
  resolved: <CheckCheck aria-hidden className="size-5 text-muted-foreground" />,
} satisfies Record<ActionSummary["state"], React.ReactNode>;

function PreviewEntry({
  action,
  now,
  onNavigate,
}: {
  action: ActionSummary;
  now: number;
  onNavigate: () => void;
}) {
  const warnings = onlyWarnings(action);
  const meta = [
    progressLabel(action),
    action.author.name,
    dayAndClock(action.startedAt, now),
  ].join(" · ");
  return (
    <li>
      <Link
        href={actionHref(action.id)}
        onClick={onNavigate}
        className="flex items-start gap-2.5 rounded-xs p-2 text-sm hover:bg-foreground/10"
      >
        <span className="mt-0.5 shrink-0">
          {warnings ? (
            <TriangleAlert aria-hidden className="size-5" />
          ) : (
            STATE_ICONS[action.state]
          )}
        </span>
        <span className="min-w-0 grow">
          <span className="sr-only">{stateLabel(action)}: </span>
          <b className="font-medium">{action.title}</b>
          <span className="block text-xs text-muted-foreground">{meta}</span>
          {action.state === "running" ? (
            <span
              role="progressbar"
              aria-label="Postęp"
              aria-valuemin={0}
              aria-valuemax={action.total}
              aria-valuenow={doneItems(action) - action.counts.skipped}
              className="mt-1.5 block h-1.5 overflow-hidden rounded-full bg-foreground/15"
            >
              <span
                className="block h-full bg-primary transition-[width] duration-500"
                style={{ width: `${progressPercent(action)}%` }}
              />
            </span>
          ) : null}
        </span>
      </Link>
    </li>
  );
}

/**
 * The indicator in the corner of every panel page: the number of failed and running actions, and a preview of up to six.
 * Also makes the end-of-action messages (spec §3.2) from two consecutive reads of the one shared poll.
 */
export default function BackgroundActions() {
  const { data, error, pageShows } = useBackgroundActions();
  const [open, setOpen] = useState(false);
  // The entries are chosen when the preview opens, so none moves from under the cursor while it is open.
  const [frozen, setFrozen] = useState<string[]>([]);

  // Messages: only for actions of mine that were running in the previous read.
  const previous = useRef<ActionSummary[] | undefined>(undefined);
  useEffect(() => {
    if (!data) return;
    for (const action of finishedMine(
      previous.current,
      data.actions,
      data.viewerId,
    )) {
      if (!pageShows(action))
        showCompletionToast(action, itemNounOf(data.nouns, action.type));
    }
    previous.current = data.actions;
  }, [data, pageShows]);

  const actions = data?.actions ?? [];
  const { failed, running } = countActions(actions);
  const unknown = !data || error;
  const description = error
    ? "nie udało się odczytać stanu"
    : !data
      ? "ładowanie"
      : [failed && `nieudane: ${failed}`, running && `trwające: ${running}`]
          .filter(Boolean)
          .join(", ") || "nic się nie dzieje";

  const onOpenChange = (next: boolean) => {
    if (next && data) setFrozen(pickPreview(data.actions, data.viewerId));
    setOpen(next);
  };
  const byId = new Map(actions.map((action) => [action.id, action]));
  const entries = frozen.flatMap((id) => byId.get(id) ?? []);
  const empty = !error && data && !failed && !running;
  const now = Date.now();

  return (
    <div className="fixed top-16 left-2 z-50 w-12 transition-[left] duration-200 ease-linear peer-data-[state=expanded]:left-[calc(var(--sidebar-width)+0.5rem)]">
      <Popover open={open} onOpenChange={onOpenChange}>
        <PopoverTrigger asChild>
          <button
            type="button"
            aria-label={`Akcje w tle, ${description}`}
            title={`Akcje w tle, ${description}`}
            aria-haspopup="dialog"
            className="flex min-h-11 w-12 flex-col items-center justify-center gap-1.5 rounded-md border bg-background px-1 py-2 text-sm font-medium tabular-nums outline-none hover:bg-card focus-visible:ring-[3px] focus-visible:ring-ring/50 aria-expanded:bg-card"
          >
            {error ? (
              <CloudOff aria-hidden className="size-5" />
            ) : unknown || (!failed && !running) ? (
              <Activity aria-hidden className="size-5 text-muted-foreground" />
            ) : (
              <>
                {failed ? (
                  <span className="flex items-center gap-1">
                    <CircleAlert
                      aria-hidden
                      className="size-4 text-destructive"
                    />
                    {failed}
                  </span>
                ) : null}
                {running ? (
                  <span className="flex items-center gap-1">
                    <LoaderCircle
                      aria-hidden
                      className="size-4 animate-spin text-primary motion-reduce:animate-none"
                    />
                    {running}
                  </span>
                ) : null}
              </>
            )}
          </button>
        </PopoverTrigger>
        <PopoverContent
          aria-label="Akcje w tle"
          side="right"
          align="start"
          className="w-100 max-w-[calc(100vw-5rem)] p-2"
        >
          {error ? (
            <p className="p-2 text-sm text-muted-foreground">
              Nie udało się odczytać stanu akcji. Same akcje działają dalej.
            </p>
          ) : empty ? (
            <p className="p-2 text-sm text-muted-foreground">
              Teraz nic nie działa w tle.
            </p>
          ) : (
            <ul>
              {entries.map((action) => (
                <PreviewEntry
                  key={action.id}
                  action={action}
                  now={now}
                  onNavigate={() => setOpen(false)}
                />
              ))}
            </ul>
          )}
          <Button
            asChild
            variant="ghost"
            size="sm"
            className="mt-1 px-2"
            onClick={() => setOpen(false)}
          >
            <Link href={ACTIONS_PAGE}>
              Wszystkie akcje w tle
              <ArrowRight />
            </Link>
          </Button>
        </PopoverContent>
      </Popover>
    </div>
  );
}
