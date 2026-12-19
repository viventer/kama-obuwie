"use client";

import { CircleAlert, ExternalLink, Info } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { Button } from "@/components/admin/ui/button";
import { Alert } from "@/components/ui/alert";
import { cn } from "@/lib/utils";
import { ACTIONS_PAGE } from "@/modules/background-actions/components/indicator/logic";
import { useFocusFallback } from "../hooks/useFocusFallback";
import type { AutomationIssue, BundleAutomationView } from "../schemas";
import {
  dayLabel,
  failureText,
  issuesOfRun,
  issuesTitle,
  issueText,
} from "./automation-texts";

const ISSUES_ID = "bundle-automation-issues";

const ActionsLink = () => (
  <Button asChild variant="outline">
    <Link href={ACTIONS_PAGE}>Akcje w tle</Link>
  </Button>
);

/** A failure of the automation itself. `role="alert"`: it is read with the page and when it appears. */
function ErrorAlert({
  children,
  action,
}: {
  children: React.ReactNode;
  action: React.ReactNode;
}) {
  return (
    <Alert variant="destructive" role="alert" className="flex-wrap">
      <CircleAlert aria-hidden />
      <p className="min-w-0 flex-1 basis-64">{children}</p>
      {action}
    </Alert>
  );
}

function RetryButton({
  busy,
  fallbackId,
  onRetry,
}: {
  busy: boolean;
  fallbackId: string;
  onRetry: () => void;
}) {
  const ref = useFocusFallback(fallbackId);
  return (
    <Button
      ref={ref}
      type="button"
      variant="outline"
      aria-disabled={busy}
      className="aria-disabled:cursor-not-allowed aria-disabled:opacity-50"
      onClick={() => {
        if (!busy) onRetry();
      }}
    >
      Spróbuj ponownie
    </Button>
  );
}

function IssueRow({
  issue,
  nextNight,
  readAt,
  onCheckModel,
}: {
  issue: AutomationIssue;
  nextNight: BundleAutomationView["nextNight"];
  readAt: number;
  onCheckModel: (key: string) => void;
}) {
  return (
    <li className="grid grid-cols-1 items-center gap-2 border-t px-4 py-2 text-sm lg:grid-cols-[16rem_minmax(0,1fr)_auto] lg:gap-4">
      <div>
        <p className="font-medium">{issue.name}</p>
        <p className="text-xs text-muted-foreground">
          {dayLabel(issue.failedAt, readAt)}
        </p>
      </div>
      <span>{issueText(issue, nextNight)}</span>
      <div className="flex flex-wrap gap-2">
        {(issue.next === "too_old" || issue.next === "by_hand") && (
          <Button
            type="button"
            variant="outline"
            aria-label={`Sprawdź model: ${issue.name}`}
            onClick={() => onCheckModel(issue.key)}
          >
            Sprawdź model
          </Button>
        )}
        {issue.kind === "unconfirmed" && issue.href && (
          <Button asChild variant="outline">
            <a
              href={issue.href}
              target="_blank"
              rel="noopener noreferrer"
              aria-label={`Otwórz w Allegro: ${issue.name} (nowa karta)`}
            >
              Otwórz w Allegro <ExternalLink aria-hidden />
            </a>
          </Button>
        )}
      </div>
    </li>
  );
}

/** The open problems of models: collapsible, red and open when they come from the last run. */
function IssuesNotice({
  issues,
  fresh,
  view,
  readAt,
  onCheckModel,
}: {
  issues: AutomationIssue[];
  fresh: AutomationIssue[];
  view: BundleAutomationView;
  readAt: number;
  onCheckModel: (key: string) => void;
}) {
  const isFresh = fresh.length > 0;
  const [open, setOpen] = useState(isFresh);
  const [wasFresh, setWasFresh] = useState(isFresh);
  // Problems of a new run open the list, those that have grown old close it.
  if (isFresh !== wasFresh) {
    setWasFresh(isFresh);
    setOpen(isFresh);
  }
  const title = issuesTitle(fresh, issues.length);

  return (
    <div className={cn("rounded-xs border", isFresh && "border-destructive")}>
      <Alert
        variant={isFresh ? "destructive" : "default"}
        role={isFresh ? "alert" : undefined}
        className="flex-wrap border-0"
      >
        {isFresh ? <CircleAlert aria-hidden /> : <Info aria-hidden />}
        <p className="min-w-0 flex-1 basis-64">{title}</p>
        <ActionsLink />
        <Button
          type="button"
          variant="ghost"
          aria-expanded={open}
          aria-controls={ISSUES_ID}
          aria-label={`${open ? "Ukryj" : "Pokaż"} modele do sprawdzenia`}
          onClick={() => setOpen(!open)}
        >
          {open ? "Ukryj" : "Pokaż"}
        </Button>
      </Alert>
      <ul id={ISSUES_ID} hidden={!open} className="m-0 list-none p-0">
        {issues.map((issue) => (
          <IssueRow
            key={issue.key}
            issue={issue}
            nextNight={view.nextNight}
            readAt={readAt}
            onCheckModel={onCheckModel}
          />
        ))}
      </ul>
    </div>
  );
}

/**
 * Above the bar: what failed or cannot be read. A part that cannot be read is said so and never shown as "nothing":
 * no settings is not "off", no list of problems is not "no problems".
 */
export default function AutomationNotices({
  view,
  readAt,
  rereading,
  fallbackId,
  onRetry,
  onCheckModel,
}: {
  view: BundleAutomationView;
  readAt: number;
  /** The page is being read again. */
  rereading: boolean;
  /** The focus goes here when "Spróbuj ponownie" has worked and is gone. */
  fallbackId: string;
  onRetry: () => void;
  onCheckModel: (key: string) => void;
}) {
  const { settings, state, issues } = view;

  if (!settings)
    return (
      <ErrorAlert
        action={
          <RetryButton
            busy={rereading}
            fallbackId={fallbackId}
            onRetry={onRetry}
          />
        }
      >
        Nie udało się odczytać ustawień automatu.
      </ErrorAlert>
    );

  const working =
    state?.status === "checking" || state?.status === "publishing";
  const failure = working ? null : failureText(settings.lastRun);
  const unknown = issues === null || state === null;
  const fresh = issuesOfRun(settings.lastRun, issues);
  if (!failure && !unknown && (!issues || issues.length === 0)) return null;

  return (
    <div className="flex flex-col gap-4">
      {failure && <ErrorAlert action={<ActionsLink />}>{failure}</ErrorAlert>}
      {unknown && (
        <ErrorAlert
          action={
            <RetryButton
              busy={rereading}
              fallbackId={fallbackId}
              onRetry={onRetry}
            />
          }
        >
          Nie udało się pobrać błędów automatu z „Akcji w tle”.
        </ErrorAlert>
      )}
      {issues && issues.length > 0 && (
        <IssuesNotice
          issues={issues}
          fresh={fresh}
          view={view}
          readAt={readAt}
          onCheckModel={onCheckModel}
        />
      )}
    </div>
  );
}
