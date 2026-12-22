"use client";

import {
  Calendar,
  CircleAlert,
  CircleCheck,
  Clock,
  ExternalLink,
  LoaderCircle,
  Minus,
  TriangleAlert,
  Undo2,
} from "lucide-react";
import { useState } from "react";
import { Button } from "@/components/admin/ui/button";
import { useToast } from "@/hooks/useToast";
import { cn } from "@/lib/utils";
import { useFocusRequest } from "@/modules/customer-service/hooks/useFocusRequest";
import type {
  AcceptClaimResult,
  ThreadView,
} from "@/modules/customer-service/types";
import { RESOLUTION_LABELS, RETURN_LABELS } from "./claimLabels";
import { usePageEnvironment } from "./environment";
import { dayOf, money, shortDate, untilDay, weekdayDate } from "./format";
import { BAD, GOOD } from "./styles";

type StepState = "ok" | "bad" | "wait" | "none";

const ICONS = {
  ok: <CircleCheck aria-hidden className={cn("size-4", GOOD)} />,
  bad: <CircleAlert aria-hidden className={cn("size-4", BAD)} />,
  wait: <Clock aria-hidden className="size-4 text-muted-foreground" />,
  none: <Minus aria-hidden className="size-4 text-muted-foreground" />,
} satisfies Record<StepState, React.ReactNode>;

function Step({
  name,
  state,
  children,
  action,
}: {
  name: string;
  state: StepState;
  children: React.ReactNode;
  action?: React.ReactNode;
}) {
  return (
    <li className="flex min-w-0 gap-2" data-state={state}>
      <span className="mt-0.5 shrink-0">{ICONS[state]}</span>
      <div className="min-w-0 space-y-1">
        <p className="text-xs text-muted-foreground">{name}</p>
        <p className="text-sm">{children}</p>
        {action}
      </div>
    </li>
  );
}

const FINISH_LABELS = {
  REFUND: "Dokończ: wyślij uznanie ze zwrotem",
  EXCHANGE: "Dokończ: wyślij uznanie z wymianą",
  PARTIAL_REFUND: "Dokończ: wyślij uznanie z częściowym zwrotem",
} as const;

/**
 * "Przebieg reklamacji": Odesłanie → Decyzja → Zwrot wpłaty. "Zwróć wpłatę" is a link to the existing refund form,
 * which does not take the amount yet, so the amount stands next to it to be typed by hand (tech-notes.md).
 */
export default function ClaimProgress({
  thread,
  onResult,
}: {
  thread: ThreadView;
  /** "Dokończ" sent the decision: the page goes on to what is next, as after "Uznaj reklamację". */
  onResult: (result: AcceptClaimResult) => void;
}) {
  const { actions, now, afterAction } = usePageEnvironment();
  const { showToast } = useToast();
  const [isFinishing, setIsFinishing] = useState(false);
  const focus = useFocusRequest();
  const { claim, row } = thread;
  if (!claim) return null;
  const isClosed = row.state === "CLOSED";
  const decision = claim.decision;
  const request = claim.returnRequest;
  const due = claim.decisionDueAt ? dayOf(claim.decisionDueAt) : null;
  const isUrgent = row.claim?.isUrgent ?? false;

  async function finish() {
    if (isFinishing) return;
    setIsFinishing(true);
    const result = await actions
      .finishClaim({ threadId: row.id })
      .catch(() => null);
    setIsFinishing(false);
    afterAction();
    if (!result?.ok) {
      showToast(result?.error.message ?? "Nie udało się dokończyć.", "error");
      return focus("finish");
    }
    const outcome = result.data;
    if (outcome.status === "UNFINISHED") {
      showToast(outcome.reason, "error");
      focus("finish");
    } else if (outcome.status === "NEW_MESSAGE") {
      showToast(
        "Pojawiła się nowa wiadomość kupującego. Przeczytaj ją i spróbuj jeszcze raz.",
        "error",
      );
      // The new message is what to read now: the conversation shows it, "Dokończ" stays for after.
      focus("finish");
    } else {
      showToast("Decyzja wysłana.", "success");
      onResult(outcome);
    }
  }

  const sending = (
    <span className="inline-flex items-center gap-1.5">
      <LoaderCircle aria-hidden className="animate-spin" />
      Wysyłanie…
    </span>
  );

  // Odesłanie
  const returnStep = request ? (
    <Step name="Odesłanie" state="ok">
      {request.method ? RETURN_LABELS[request.method] : "ustalone poza panelem"}
      {request.sentAt ? ` · ${shortDate(request.sentAt)}` : ""}
    </Step>
  ) : (
    <Step name="Odesłanie" state="none">
      {isClosed ? "–" : "jeszcze nie wybrane"}
    </Step>
  );

  // Decyzja
  let decisionStep: React.ReactNode;
  if (decision) {
    const label =
      decision.status === "REJECTED"
        ? "Odrzucona"
        : decision.resolution
          ? `Uznana: ${RESOLUTION_LABELS[decision.resolution].toLowerCase()}`
          : "Uznana";
    decisionStep = (
      <Step name="Decyzja" state="ok">
        {label}
        {decision.amount ? ` ${money(decision.amount)}` : ""}
        {decision.decidedAt ? ` · ${shortDate(decision.decidedAt)}` : ""}
      </Step>
    );
  } else if (claim.unfinished) {
    decisionStep = (
      <Step
        name="Decyzja"
        state="bad"
        action={
          <>
            <Button
              type="button"
              variant="important"
              data-focus="finish"
              disabled={isFinishing}
              onClick={finish}
            >
              {isFinishing
                ? sending
                : FINISH_LABELS[claim.unfinished.resolution]}
            </Button>
            <p className="text-xs text-muted-foreground">
              Przed wysłaniem sprawdzimy, czy decyzja jednak nie doszła.
            </p>
          </>
        }
      >
        <b>Nie wysłana:</b> Allegro odrzuciło zapytanie
        {request?.sentAt ? ` ${shortDate(request.sentAt)}` : ""}. Prośba o
        odesłanie przeszła.
      </Step>
    );
  } else if (
    request &&
    request.method !== "RETURN_NOT_REQUIRED" &&
    row.reminder
  ) {
    const isToday = row.reminder.isDue;
    decisionStep = (
      <Step name="Decyzja" state={isToday ? "bad" : "wait"}>
        po otrzymaniu butów · przypomnienie{" "}
        {isToday ? <b>dziś</b> : weekdayDate(row.reminder.day)}
      </Step>
    );
  } else {
    decisionStep = (
      <Step name="Decyzja" state="none">
        {isClosed ? "–" : "brak"}
      </Step>
    );
  }

  // Zwrot wpłaty
  const refund = claim.refund;
  const link = (href: string, text: string, isImportant: boolean) => (
    <Button asChild variant={isImportant ? "important" : "default"}>
      <a href={href} target="_blank" rel="noreferrer">
        {isImportant && <Undo2 aria-hidden />}
        {text}
        {!isImportant && <ExternalLink aria-hidden />}
        <span className="sr-only"> (nowa karta)</span>
      </a>
    </Button>
  );
  let refundStep: React.ReactNode;
  switch (refund.status) {
    case "NOT_YET":
      refundStep = (
        <Step name="Zwrot wpłaty" state="none">
          po uznaniu ze zwrotem
        </Step>
      );
      break;
    case "NOT_NEEDED":
      refundStep = (
        <Step name="Zwrot wpłaty" state="none">
          nie dotyczy
        </Step>
      );
      break;
    case "TO_DO":
      refundStep = (
        <Step
          name="Zwrot wpłaty"
          state="wait"
          action={link(
            refund.href,
            `Zwróć wpłatę ${money(refund.amount)}`,
            true,
          )}
        >
          <b>do zrobienia:</b> {money(refund.amount)}
          <span className="block text-xs text-muted-foreground">
            Kwotę wpisz w formularzu zwrotu.
          </span>
        </Step>
      );
      break;
    case "DONE":
      refundStep = (
        <Step name="Zwrot wpłaty" state="ok">
          {money(refund.amount)} ·{" "}
          {refund.at ? `zlecony ${shortDate(refund.at)}` : "wykonany"}
        </Step>
      );
      break;
    case "IN_SALES_CENTER":
      refundStep = (
        <Step
          name="Zwrot wpłaty"
          state="wait"
          action={link(refund.href, "Zwrot w Sales Center", false)}
        >
          <b>{money(refund.amount)}</b>: To zamówienie ma już zwrot wpłaty.
          Kolejny zrób w Allegro.
        </Step>
      );
      break;
    case "BY_TRANSFER":
      refundStep = (
        <Step name="Zwrot wpłaty" state="wait">
          <b>do zrobienia:</b> {money(refund.amount)}
          <span className="block text-xs text-muted-foreground">
            Zamówienie za pobraniem: zwróć kwotę przelewem na konto kupującego.
          </span>
        </Step>
      );
      break;
    case "UNKNOWN":
      refundStep = (
        <Step
          name="Zwrot wpłaty"
          state="wait"
          action={link(refund.href, "Zwrot w Sales Center", false)}
        >
          Decyzja zapadła poza panelem: sprawdź zwrot w Sales Center.
        </Step>
      );
      break;
  }

  const ended = Boolean(decision) || isClosed;
  return (
    <section
      aria-label="Przebieg reklamacji"
      className="flex flex-col gap-3 rounded-xs border bg-card p-3"
    >
      <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
        <p className="text-sm">
          <b>Reklamacja</b> złożona {shortDate(claim.filedAt)}
          {claim.expectation ? ` · oczekuje: ${claim.expectation}` : ""}
          {claim.basis ? ` · ${claim.basis}` : ""}
        </p>
        {due && (
          <p
            className={cn(
              "flex items-center gap-1.5 text-sm",
              !ended && isUrgent && cn("font-medium", BAD),
              ended && "text-muted-foreground",
            )}
          >
            {!ended && isUrgent ? (
              <TriangleAlert aria-hidden className="size-4" />
            ) : (
              <Calendar aria-hidden className="size-4" />
            )}
            {decision
              ? `Decyzja wysłana ${decision.decidedAt ? shortDate(decision.decidedAt) : ""}, termin był do ${shortDate(due)}`
              : isClosed
                ? `Termin decyzji był ${shortDate(due)}`
                : `Decyzja do ${weekdayDate(due)}, ${untilDay(due, now)}. Bez decyzji Allegro uzna reklamację.`}
          </p>
        )}
      </div>
      <ol className="grid list-none grid-cols-[repeat(auto-fit,minmax(11rem,1fr))] gap-3">
        {returnStep}
        {decisionStep}
        {refundStep}
      </ol>
    </section>
  );
}
