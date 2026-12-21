"use client";

import {
  ArrowRight,
  CircleCheck,
  Info,
  Pencil,
  TriangleAlert,
  Undo2,
} from "lucide-react";
import Link from "next/link";
import type { ReactNode } from "react";
import { Button } from "@/components/admin/ui/button";
import type { ThreadTab } from "@/modules/customer-service/schemas";
import { TAB_LABELS } from "@/modules/customer-service/templateFields";
import type {
  ThreadListView,
  ThreadView,
} from "@/modules/customer-service/types";
import { usePageEnvironment } from "./environment";
import ReminderForm, { type ReminderOutcome } from "./ReminderForm";
import { BAD, GOOD } from "./styles";

const PLACES: Record<ThreadTab, string> = {
  MESSAGES: "Wiadomościach",
  DISPUTES: "Dyskusjach",
  CLAIMS: "Reklamacjach",
};

const TAB_ORDER: ThreadTab[] = ["MESSAGES", "DISPUTES", "CLAIMS"];

/** "Następna: login · temat" or the way to the other tabs when the queue of this one is empty. */
export function NextTarget({
  tab,
  nextOpen,
  counts,
  threadId,
}: {
  tab: ThreadTab;
  nextOpen: ThreadListView["nextOpen"];
  counts: ThreadListView["counts"];
  threadId: string;
}) {
  const { threadHref, tabHref } = usePageEnvironment();
  if (nextOpen && nextOpen.id !== threadId)
    return (
      <Button asChild variant="important" data-focus="next">
        <Link href={threadHref(tab, nextOpen.id)}>
          Następna: {nextOpen.buyerLogin} · {nextOpen.topic}
          <ArrowRight aria-hidden />
        </Link>
      </Button>
    );
  return (
    <>
      <span className="text-sm" data-focus="next" tabIndex={-1}>
        To była ostatnia sprawa w „W toku” w {PLACES[tab]}.
      </span>
      {TAB_ORDER.filter(
        (other) => other !== tab && counts[other].count > 0,
      ).map((other) => (
        <Button key={other} asChild>
          <Link href={tabHref(other)}>
            {TAB_LABELS[other]} ({counts[other].count})
          </Link>
        </Button>
      ))}
    </>
  );
}

/** What is done: a sent message, a mark, a reminder. A thread that is not in the queue any more leaves a way on. */
export function Done({
  children,
  isWarning = false,
  actions,
  target,
}: {
  children: ReactNode;
  isWarning?: boolean;
  actions?: ReactNode;
  target: ReactNode;
}) {
  const Icon = isWarning ? TriangleAlert : CircleCheck;
  return (
    <div
      role="status"
      className="flex flex-wrap items-center gap-x-3 gap-y-2 rounded-xs border bg-card px-3 py-3 text-sm"
    >
      <Icon aria-hidden className={`size-5 ${isWarning ? BAD : GOOD}`} />
      <p className="min-w-0 flex-1 basis-60">{children}</p>
      {actions}
      {target}
    </div>
  );
}

export function UndoButton({ onClick }: { onClick: () => void }) {
  return (
    <Button type="button" data-focus="undo" onClick={onClick}>
      <Undo2 aria-hidden />
      Cofnij
    </Button>
  );
}

/**
 * "Co dalej z tą sprawą?": after a message of a discussion or a claim, or for a thread without a mark. Leaving without
 * a choice keeps the thread "Do odpowiedzi", so it comes back in the queue.
 */
export default function NextSteps({
  thread,
  title,
  isAfterSending,
  hint,
  onWrite,
  onDone,
}: {
  thread: ThreadView;
  title: string;
  isAfterSending: boolean;
  /** For example the refund that is still to do. */
  hint?: ReactNode;
  onWrite?: () => void;
  onDone: (outcome: ReminderOutcome) => void;
}) {
  return (
    <section
      aria-labelledby={`steps-title-${thread.row.id}`}
      className="flex flex-col gap-2 rounded-xs border bg-card p-3"
    >
      <h3
        id={`steps-title-${thread.row.id}`}
        className="flex items-start gap-2 text-sm font-medium"
      >
        {isAfterSending ? (
          <CircleCheck
            aria-hidden
            className={`mt-0.5 size-4 shrink-0 ${GOOD}`}
          />
        ) : (
          <Info
            aria-hidden
            className="mt-0.5 size-4 shrink-0 text-muted-foreground"
          />
        )}
        {title}
      </h3>
      {isAfterSending && (
        <p className="text-sm text-muted-foreground">
          Bez wyboru sprawa zostaje „Do odpowiedzi” i wróci w kolejce.
        </p>
      )}
      {hint}
      <ReminderForm
        thread={thread}
        idPrefix="steps"
        withResolve
        onDone={onDone}
      />
      {onWrite && (
        <div>
          <Button
            type="button"
            variant="ghost"
            data-focus="text"
            onClick={onWrite}
          >
            <Pencil aria-hidden />
            Napisz kolejną wiadomość
          </Button>
        </div>
      )}
    </section>
  );
}
