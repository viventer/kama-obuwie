"use client";

import {
  CheckCheck,
  ChevronDown,
  CircleStop,
  Download,
  Play,
  RefreshCw,
} from "lucide-react";
import type { ReactNode } from "react";
import { Button } from "@/components/ui/button";
import { onlyWarnings } from "@/modules/background-actions/components/indicator/logic";
import {
  dayAndClock,
  resultButtonLabel,
} from "@/modules/background-actions/format";
import type { ActionSummary } from "@/server/background-actions/types";
import { ACTION_ICONS, FOCUS_TARGET, tally } from "./status";
import type { BlockOperations } from "./useBlockOperations";

/** The two lines of the result column: what the action came to, and the numbers behind it. */
function outcome(action: ActionSummary): [string, ReactNode] {
  const n = tally(action);
  const succeeded = `udane ${n.succeeded} z ${n.total}`;
  switch (action.state) {
    case "failed":
      if (onlyWarnings(action))
        return [`Do załatwienia: ${n.failed}`, succeeded];
      if (action.repeats) return ["Nieudane", `${action.repeats}. raz z rzędu`];
      return [
        `Nieudane: ${n.failed}`,
        n.skipped ? `${succeeded}, pominięte: ${n.skipped}` : succeeded,
      ];
    case "running":
      return [
        `${action.stopped ? "Zatrzymywanie" : "Trwa"}, ${n.done} z ${n.total}`,
        [
          n.failed > 0 && <b key="failed">nieudane: {n.failed}</b>,
          n.running > 0 && `w toku: ${n.running}`,
          n.waiting > 0 && `czeka: ${n.waiting}`,
        ]
          .filter(Boolean)
          .flatMap((part, index) => (index ? [", ", part] : [part])),
      ];
    case "stopped":
      return ["Zatrzymana", `${succeeded}, pominięte: ${n.skipped}`];
    case "resolved":
      return ["Załatwiona ręcznie", succeeded];
    default:
      return ["Udana", succeeded];
  }
}

/** The note under the buttons: what "Ponów nieudane" leaves alone, or that the rest is settled one by one. */
function note(action: ActionSummary, failedRows: number): string {
  const { counts } = action;
  if (action.state === "resolved") return "";
  const rest = [
    [counts.data_error, "do poprawy"],
    [counts.needs_check, "do sprawdzenia"],
    [counts.warning, "z ostrzeżeniem"],
  ]
    .filter(([count]) => count)
    .map(([count, text]) => `${count} ${text}`)
    .join(", ");
  if (!rest) return "";
  if (counts.transient_error) return `„Ponów nieudane” pominie: ${rest}`;
  return action.state === "failed" && failedRows > 1
    ? `Do załatwienia osobno: ${rest}`
    : "";
}

/** The band of an action: state, title, author, result and the buttons of the whole action. */
export function ActionBand({
  action,
  title,
  headingLevel,
  now,
  ops,
  expanded,
  canExpand,
  detailsId,
  failedRows,
  onToggle,
  onStop,
  onRetryFailed,
  onResolve,
  onRunSkipped,
  titleId,
}: {
  action: ActionSummary;
  title: string;
  headingLevel: "h2" | "h3";
  now: number;
  ops: BlockOperations;
  expanded: boolean;
  canExpand: boolean;
  detailsId: string;
  /** Rows with a failed item, for the note. */
  failedRows: number;
  onToggle: () => void;
  onStop: (opener: HTMLElement) => void;
  onRetryFailed: () => void;
  onResolve: () => void;
  onRunSkipped: () => void;
  titleId: string;
}) {
  const n = tally(action);
  const [main, second] = outcome(action);
  const { icon: Icon, className: iconClass } = ACTION_ICONS[action.state];
  const Heading = headingLevel;
  const busy = ops.pending.has("@action");
  const label = (text: string) => `${text}: ${title}`;
  const info =
    action.resolved && action.state === "resolved"
      ? `, załatwione: ${action.resolved.by.name}, ${dayAndClock(action.resolved.at, now)}`
      : action.stopped
        ? `, zatrzymane: ${action.stopped.by.name}, ${dayAndClock(action.stopped.at, now)}`
        : "";
  const hint = note(action, failedRows);

  return (
    <div className="grid min-h-15 grid-cols-[1.25rem_minmax(0,1fr)_13.5rem_26rem] items-center gap-x-3.5 bg-card px-3.5 py-2">
      <Icon className={`size-5 ${iconClass}`} aria-hidden />
      <div className="min-w-0">
        <Heading
          id={titleId}
          tabIndex={-1}
          className={`w-fit font-medium ${FOCUS_TARGET}`}
        >
          {title}
        </Heading>
        <p className="text-xs text-muted-foreground">
          {action.author.name}, {dayAndClock(action.startedAt, now)}
          {info}
        </p>
      </div>
      <div className="tabular-nums">
        <p className="font-medium">{main}</p>
        {action.state === "running" && (
          <div
            role="progressbar"
            aria-label={`Postęp: ${title}`}
            aria-valuemin={0}
            aria-valuemax={n.total}
            aria-valuenow={n.done}
            className="my-0.5 h-1.5 overflow-hidden rounded-full bg-foreground/15"
          >
            <span
              className="block h-full bg-ring transition-[width] duration-500"
              style={{ width: `${(100 * n.done) / Math.max(n.total, 1)}%` }}
            />
          </div>
        )}
        {canExpand ? (
          <button
            type="button"
            aria-expanded={expanded}
            aria-controls={detailsId}
            title={`${expanded ? "Ukryj" : "Pokaż"} elementy`}
            onClick={onToggle}
            className="-ml-1 inline-flex min-h-6 items-center gap-1 rounded-xs px-1 text-left text-xs text-muted-foreground hover:bg-foreground/10 hover:text-foreground focus-visible:outline-2 focus-visible:outline-ring"
          >
            <span className="underline decoration-current/50 underline-offset-3">
              {second}
            </span>
            <ChevronDown
              className={`size-3.5 ${expanded ? "rotate-180" : ""}`}
              aria-hidden
            />
          </button>
        ) : (
          <p className="text-xs text-muted-foreground">{second}</p>
        )}
      </div>
      <div className="flex flex-col items-end gap-1">
        <div className="flex flex-wrap justify-end gap-1.5">
          {action.result && n.succeeded > 0 && (
            <Button
              asChild
              size="sm"
              variant={action.state === "succeeded" ? "default" : "outline"}
            >
              <a
                href={action.result.href}
                aria-label={label(
                  resultButtonLabel(action.result, n.succeeded),
                )}
              >
                <Download aria-hidden />
                {resultButtonLabel(action.result, n.succeeded)}
              </a>
            </Button>
          )}
          {action.state === "running" && n.waiting > 0 && (
            <Button
              type="button"
              size="sm"
              variant="outline"
              disabled={busy}
              aria-label={label("Zatrzymaj")}
              onClick={(event) => onStop(event.currentTarget)}
            >
              <CircleStop aria-hidden />
              Zatrzymaj
            </Button>
          )}
          {n.skipped > 0 && action.state !== "running" && (
            <Button
              type="button"
              size="sm"
              variant="outline"
              disabled={busy}
              aria-label={label(`Uruchom pominięte (${n.skipped})`)}
              onClick={onRunSkipped}
            >
              <Play aria-hidden />
              Uruchom pominięte ({n.skipped})
            </Button>
          )}
          {n.transient > 0 && n.total > 1 && action.state !== "resolved" && (
            <Button
              type="button"
              size="sm"
              variant={n.transient > 1 ? "important" : "outline"}
              disabled={busy}
              aria-label={label(`Ponów nieudane (${n.transient})`)}
              onClick={onRetryFailed}
            >
              <RefreshCw aria-hidden />
              Ponów nieudane ({n.transient})
            </Button>
          )}
          {action.state === "failed" && (
            <Button
              type="button"
              size="sm"
              variant="ghost"
              disabled={busy}
              aria-label={label("Oznacz jako załatwione")}
              onClick={onResolve}
            >
              <CheckCheck aria-hidden />
              Oznacz jako załatwione
            </Button>
          )}
        </div>
        {hint && <p className="text-xs text-muted-foreground">{hint}</p>}
      </div>
    </div>
  );
}
