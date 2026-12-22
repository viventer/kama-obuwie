"use client";

import {
  Bell,
  Check,
  Clock,
  CloudOff,
  Lock,
  Pencil,
  RefreshCw,
  TriangleAlert,
  User,
} from "lucide-react";
import { useRouter } from "next/navigation";
import { type ReactNode, useRef, useState } from "react";
import { Button } from "@/components/admin/ui/button";
import { useToast } from "@/hooks/useToast";
import { useFocusRequest } from "@/modules/customer-service/hooks/useFocusRequest";
import { useReplyDraft } from "@/modules/customer-service/hooks/useReplyDraft";
import { useThreadOpened } from "@/modules/customer-service/hooks/useThreadOpened";
import type {
  AcceptClaimResult,
  ReplyVersionDetails,
  ThreadListView,
  ThreadView,
} from "@/modules/customer-service/types";
import type { AiLimits, AiProposalView } from "@/server/ai/types";
import AcceptClaimDialog from "./AcceptClaimDialog";
import ClaimProgress from "./ClaimProgress";
import Conversation from "./Conversation";
import { usePageEnvironment } from "./environment";
import { clock, money, shortDate, untilDay, weekdayDate, when } from "./format";
import NextSteps, { Done, NextTarget, UndoButton } from "./NextSteps";
import { Notice } from "./Notice";
import type { ReminderOutcome } from "./ReminderForm";
import ReplyPanel, { type SentInfo } from "./ReplyPanel";
import ReviewPanel from "./ReviewPanel";
import { BAD } from "./styles";
import ThreadHeader from "./ThreadHeader";
import type { PageLinks, PageUi } from "./ui";

const STATE_NAMES = {
  TO_REPLY: "Do odpowiedzi",
  REMINDER: "Przypomnienie",
  RESOLVED: "Rozwiązane",
  NO_REPLY_NEEDED: "Nie wymaga odpowiedzi",
  CLOSED: "Zakończone",
} as const;

type Flow =
  | { kind: "SENT"; info: SentInfo }
  | {
      kind: "ACCEPTED";
      result: Extract<AcceptClaimResult, { status: "ACCEPTED" }>;
    }
  | {
      kind: "RETURN_REQUESTED";
      result: Extract<AcceptClaimResult, { status: "RETURN_REQUESTED" }>;
    }
  | { kind: "UNFINISHED"; reason: string }
  | { kind: "NO_REPLY" }
  | { kind: "OUTCOME"; outcome: ReminderOutcome };

function initialFlow(thread: ThreadView, ui: PageUi): Flow | null {
  if (ui.sendResult?.status === "SENT")
    return {
      kind: "SENT",
      info: {
        kind: "REPLY",
        sentAt: ui.sendResult.sentAt,
        warnings: ui.sendResult.warnings,
      },
    };
  const accepted = ui.acceptResult;
  if (accepted?.status === "ACCEPTED")
    return { kind: "ACCEPTED", result: accepted };
  if (accepted?.status === "RETURN_REQUESTED")
    return { kind: "RETURN_REQUESTED", result: accepted };
  if (accepted?.status === "UNFINISHED")
    return { kind: "UNFINISHED", reason: accepted.reason };
  if (ui.justMarkedNoReply && thread.row.state === "NO_REPLY_NEEDED")
    return { kind: "NO_REPLY" };
  return null;
}

function typeOf(thread: ThreadView): string {
  const { row } = thread;
  if (row.tab === "MESSAGES") return "Wiadomość";
  if (row.tab === "CLAIMS") return "Reklamacja";
  return row.source === "ISSUES" ? "Starsza dyskusja" : "Problem z zakupem";
}

/**
 * The open thread: the head, the conversation, and at the bottom either the reply or what comes next. Everything that
 * happens after an action (sent, marked, a reminder) is kept here until the person moves on, because the page is read
 * again after every action and the thread may no longer be in the queue.
 */
export default function ThreadWorkspace({
  list,
  thread,
  proposal,
  limits,
  versions,
  ui,
  links,
  context,
}: {
  list: Pick<ThreadListView, "counts" | "nextOpen">;
  thread: ThreadView;
  proposal: AiProposalView | null;
  limits: AiLimits;
  versions: ReplyVersionDetails[];
  ui: PageUi;
  links: PageLinks;
  /** The offer, the order and its refunds: drawn on the server. */
  context: ReactNode;
}) {
  const { actions, now, afterAction } = usePageEnvironment();
  const { showToast } = useToast();
  const router = useRouter();
  const focus = useFocusRequest();
  const { row, claim } = thread;
  const draft = useReplyDraft({ thread, proposal, limits, versions });
  const openedBy = useThreadOpened(row.id, row.openedBy);

  const [flow, setFlow] = useState<Flow | null>(() => initialFlow(thread, ui));
  const [isWriting, setIsWriting] = useState(false);
  const [isReminderOpen, setIsReminderOpen] = useState(
    ui.reminderDay !== undefined,
  );
  const [isClaimOpen, setIsClaimOpen] = useState(ui.claimDialog !== undefined);

  const conversation = thread.conversation;
  const knownIds = useRef(
    new Set(
      conversation.status === "OK"
        ? conversation.messages.map((message) => message.id)
        : [],
    ),
  );
  const newIds = new Set(
    conversation.status === "OK"
      ? conversation.messages
          .filter((message) => !knownIds.current.has(message.id))
          .map((message) => message.id)
      : [],
  );

  function finish(outcome: ReminderOutcome) {
    setFlow({ kind: "OUTCOME", outcome });
    focus("next");
  }

  /** After "Uznaj reklamację" and "Dokończ": the page goes on to what is next. */
  function onClaimResult(result: AcceptClaimResult) {
    setIsClaimOpen(false);
    if (result.status === "ACCEPTED") {
      setFlow({ kind: "ACCEPTED", result });
      // The money is the next thing to do, else the thread is ready to be resolved.
      focus(result.refund.status === "TO_DO" ? "refund" : "resolve");
    } else if (result.status === "RETURN_REQUESTED") {
      setFlow({ kind: "RETURN_REQUESTED", result });
      focus("next");
    } else if (result.status === "UNFINISHED") {
      setFlow({ kind: "UNFINISHED", reason: result.reason });
      focus("finish");
    }
  }

  const next = (
    <NextTarget
      tab={row.tab}
      nextOpen={list.nextOpen}
      counts={list.counts}
      threadId={row.id}
    />
  );

  // ---------- The notices of the thread ----------
  const notices: ReactNode[] = [];
  if (openedBy)
    notices.push(
      <Notice key="opened" tone="info" icon={<User aria-hidden />}>
        <p>
          <b>{openedBy} ma otwarty ten wątek.</b> Możesz odpowiadać, ale
          sprawdź, czy nie piszecie jednocześnie.
        </p>
      </Notice>,
    );
  const reminderLabel = row.reminder
    ? row.reminder.isDue
      ? "na dziś"
      : weekdayDate(row.reminder.day)
    : null;
  if (thread.note)
    notices.push(
      <p
        key="note"
        className="rounded-xs border-l-4 border-l-foreground/30 bg-card px-3 py-1.5 text-sm"
      >
        <b>
          {row.state === "REMINDER" && reminderLabel
            ? `Przypomnienie ${reminderLabel}. `
            : ""}
          Notatka
        </b>{" "}
        <span className="text-muted-foreground">
          ({thread.note.by.name}, {when(thread.note.at, now)})
        </span>
        : {thread.note.text}
      </p>,
    );
  else if (row.state === "REMINDER" && reminderLabel)
    notices.push(
      <p
        key="reminder"
        className="rounded-xs border-l-4 border-l-foreground/30 bg-card px-3 py-1.5 text-sm"
      >
        <b>Przypomnienie {reminderLabel}</b>
      </p>,
    );
  if (row.firstReplyDueAt) {
    const isLate = row.firstReplyDueAt.slice(0, 10) <= now.slice(0, 10);
    notices.push(
      <Notice
        key="first"
        tone={isLate ? "bad" : "info"}
        icon={<Clock aria-hidden className={isLate ? BAD : undefined} />}
      >
        <p>
          <b>Pierwsza odpowiedź do {when(row.firstReplyDueAt, now)}.</b> Potem
          może włączyć się Allegro.
        </p>
      </Notice>,
    );
  }
  const due = claim?.decisionDueAt ?? null;
  if (
    claim &&
    due &&
    row.claim?.isUrgent &&
    row.state !== "TO_REPLY" &&
    !row.reminder?.isDue
  )
    notices.push(
      <Notice
        key="urgent"
        tone="bad"
        icon={<TriangleAlert aria-hidden className={BAD} />}
      >
        <p>
          <b>
            Brak decyzji w Allegro, termin {shortDate(due)} (
            {untilDay(due.slice(0, 10), now)}).
          </b>
        </p>
        {row.reminder && (
          <p>
            Przypomnienie jest ustawione na {weekdayDate(row.reminder.day)},
            czyli po terminie. Bez decyzji Allegro uzna reklamację
            automatycznie.
          </p>
        )}
      </Notice>,
    );
  if (row.state === "CLOSED") {
    const closing =
      conversation.status === "OK"
        ? conversation.messages.findLast(
            (message) => message.from === "ALLEGRO",
          )
        : undefined;
    notices.push(
      <Notice key="closed" tone="info" icon={<Lock aria-hidden />}>
        <p>
          <b>
            Zakończona w Allegro{closing ? ` ${shortDate(closing.at)}` : ""}.
          </b>{" "}
          Nowej wiadomości nie da się już wysłać.
        </p>
      </Notice>,
    );
  }

  // ---------- The bottom of the left column ----------
  const lastMessageId =
    conversation.status === "OK" ? conversation.lastMessageId : "";
  const isToAnswer = row.state === "TO_REPLY" || row.state === "REMINDER";
  const canWrite =
    thread.canSend &&
    conversation.status === "OK" &&
    (isToAnswer || isWriting) &&
    !(row.isUnmarked && !isWriting);

  async function undo() {
    const result = await actions
      .undoNoReplyNeeded({ threadId: row.id })
      .catch(() => null);
    afterAction();
    if (!result?.ok) {
      showToast(result?.error.message ?? "Nie udało się cofnąć.", "error");
      return;
    }
    setFlow(null);
    focus("text");
  }

  const sentTitle = (info: SentInfo, at: string) =>
    `${info.kind === "END_REQUEST" ? "Prośba o zakończenie wysłana" : "Wysłano"} o ${clock(at)}.`;

  function bottom(): ReactNode {
    if (conversation.status === "UNAVAILABLE") return null;
    if (flow?.kind === "SENT") {
      const { info } = flow;
      const warnings = info.warnings.map((warning) => (
        <Notice
          key={warning}
          tone="bad"
          role="status"
          icon={<TriangleAlert aria-hidden className={BAD} />}
        >
          <p>{warning}</p>
        </Notice>
      ));
      if (row.tab === "MESSAGES")
        return (
          <>
            {warnings}
            <Done
              isWarning={info.warnings.length > 0}
              actions={
                <Button
                  type="button"
                  variant="ghost"
                  onClick={() => setIsReminderOpen(true)}
                >
                  <Bell aria-hidden />
                  Przypomnij mimo to
                </Button>
              }
              target={next}
            >
              {sentTitle(info, info.sentAt)} Wątek rozwiązany.
            </Done>
          </>
        );
      return (
        <>
          {warnings}
          <NextSteps
            thread={thread}
            title={`${sentTitle(info, info.sentAt)} Co dalej z tą sprawą?`}
            isAfterSending
            onDone={finish}
          />
        </>
      );
    }
    if (flow?.kind === "ACCEPTED") {
      const { result } = flow;
      const refund = result.refund;
      return (
        <>
          {result.warnings.map((warning) => (
            <Notice key={warning} tone="bad" role="status">
              <p>{warning}</p>
            </Notice>
          ))}
          <NextSteps
            thread={thread}
            title={`Uznanie wysłane o ${clock(result.sentAt)}. Co dalej z tą sprawą?`}
            isAfterSending
            hint={
              refund.status === "TO_DO" ? (
                <p className="flex flex-wrap items-center gap-2 text-sm">
                  <TriangleAlert aria-hidden className={`size-4 ${BAD}`} />
                  Pieniądze jeszcze nie wyszły.
                  <Button asChild variant="important">
                    <a
                      href={refund.href}
                      target="_blank"
                      rel="noreferrer"
                      data-focus="refund"
                    >
                      Zwróć wpłatę {money(refund.amount)}
                      <span className="sr-only"> (nowa karta)</span>
                    </a>
                  </Button>
                </p>
              ) : refund.status === "BY_TRANSFER" ? (
                <p className="flex flex-wrap items-center gap-2 text-sm">
                  <TriangleAlert aria-hidden className={`size-4 ${BAD}`} />
                  Pieniądze jeszcze nie wyszły. Zamówienie za pobraniem: zwróć{" "}
                  {money(refund.amount)} przelewem na konto kupującego.
                </p>
              ) : refund.status === "IN_SALES_CENTER" ? (
                <p className="text-sm">
                  To zamówienie ma już zwrot wpłaty. Kolejny zrób w Allegro.
                </p>
              ) : undefined
            }
            onDone={finish}
          />
        </>
      );
    }
    if (flow?.kind === "RETURN_REQUESTED") {
      const { result } = flow;
      return (
        <>
          {result.warnings.map((warning) => (
            <Notice key={warning} tone="bad" role="status">
              <p>{warning}</p>
            </Notice>
          ))}
          <Done isWarning={result.isTooLate} target={next}>
            Prośba o odesłanie wysłana o {clock(result.sentAt)}.{" "}
            {result.isTooLate
              ? "Przypomnienie wypada dziś: buty mogą nie dotrzeć przed terminem."
              : `Przypomnienie ${weekdayDate(result.reminderDay)} o 7:00.`}
          </Done>
        </>
      );
    }
    if (flow?.kind === "UNFINISHED")
      return (
        <Notice
          tone="bad"
          role="alert"
          icon={<TriangleAlert aria-hidden className={BAD} />}
        >
          <p>
            <b>Wiadomość doszła, decyzja nie.</b> {flow.reason}
          </p>
          <p className="text-muted-foreground">
            Użyj „Dokończ” w przebiegu reklamacji: sprawdzimy, czy decyzja
            jednak nie doszła.
          </p>
        </Notice>
      );
    if (flow?.kind === "NO_REPLY" || row.state === "NO_REPLY_NEEDED")
      return (
        <Done
          actions={<UndoButton onClick={undo} />}
          target={flow ? next : null}
        >
          Oznaczone: nie wymaga odpowiedzi.
          {flow ? " Wątek zniknął z „W toku”." : ""}
        </Done>
      );
    if (flow?.kind === "OUTCOME")
      return (
        <Done target={next}>
          {flow.outcome.kind === "RESOLVED"
            ? "Sprawa rozwiązana."
            : `Przypomnienie ustawione na ${weekdayDate(flow.outcome.day)}, 7:00.`}
        </Done>
      );
    if (row.state === "CLOSED" || !thread.canSend) return null;
    if (row.state === "RESOLVED" && !isWriting)
      return (
        <Done
          actions={
            <Button
              type="button"
              data-focus="write"
              onClick={() => {
                setIsWriting(true);
                focus("text");
              }}
            >
              <Pencil aria-hidden />
              Napisz jeszcze raz
            </Button>
          }
          target={null}
        >
          Odpowiedziane, sprawa rozwiązana.
        </Done>
      );
    if (row.isUnmarked && !isWriting)
      return (
        <NextSteps
          thread={thread}
          title={`Ostatnia odpowiedź: ${when(row.lastMessageAt, now)}. Sprawa nie ma oznaczenia, więc liczy się jako „Do odpowiedzi”.`}
          isAfterSending={false}
          onWrite={() => {
            setIsWriting(true);
            focus("text");
          }}
          onDone={finish}
        />
      );
    if (!canWrite) return null;
    return (
      <ReplyPanel
        thread={thread}
        draft={draft}
        lastMessageId={lastMessageId}
        ui={ui}
        salesCenter={links.salesCenter}
        focus={focus}
        onSent={(info) => {
          setFlow({ kind: "SENT", info });
          // "Rozwiązane" waits for the decision of a claim: "Jutro" is the first button that works.
          focus(
            row.tab === "MESSAGES"
              ? "next"
              : claim && !claim.decision
                ? "tomorrow"
                : "resolve",
          );
        }}
        extraActions={
          claim && !claim.decision && !claim.unfinished ? (
            <Button
              type="button"
              variant="important"
              data-focus="claim"
              onClick={() => setIsClaimOpen(true)}
            >
              <Check aria-hidden />
              Uznaj reklamację…
            </Button>
          ) : null
        }
      />
    );
  }

  const meta = [
    typeOf(thread) === (thread.reason ?? "").slice(0, typeOf(thread).length)
      ? null
      : typeOf(thread),
    thread.reason,
    `Allegro: ${thread.allegroStatus}`,
    `u nas: ${STATE_NAMES[row.state]}`,
    thread.order ? `zamówienie ${thread.order.number}` : null,
  ]
    .filter(Boolean)
    .join(" · ");

  const showsReview =
    conversation.status === "OK" &&
    canWrite &&
    flow === null &&
    !(draft.subjectKey === null && draft.text === "");

  return (
    <article
      aria-label={`Sprawa ${row.buyerLogin}`}
      className="flex min-w-0 flex-col gap-3 rounded-xs border bg-card p-4"
    >
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0 flex-1 basis-72">
          <h2 className="text-lg font-medium">
            {row.buyerLogin}{" "}
            <span className="text-muted-foreground">· {row.topic}</span>
          </h2>
          <p className="text-[0.8125rem] text-muted-foreground">{meta}</p>
        </div>
        <ThreadHeader
          thread={thread}
          isReminderOpen={isReminderOpen}
          initialDay={ui.reminderDay}
          onReminderOpenChange={setIsReminderOpen}
          onNoReplyNeeded={() => {
            setFlow({ kind: "NO_REPLY" });
            focus("undo");
          }}
          onOutcome={finish}
        />
      </div>

      <div className="grid min-w-0 gap-5 xl:grid-cols-[minmax(0,1fr)_20rem]">
        <div className="flex min-w-0 flex-col gap-3">
          {conversation.status === "UNAVAILABLE" ? (
            <Notice
              tone="bad"
              role="alert"
              icon={<CloudOff aria-hidden className={BAD} />}
              actions={
                <Button
                  type="button"
                  onClick={() => {
                    router.refresh();
                    focus("text");
                  }}
                >
                  <RefreshCw aria-hidden />
                  Spróbuj ponownie
                </Button>
              }
            >
              <p>
                <b>Nie udało się pobrać rozmowy z Allegro.</b>
              </p>
              <p>
                Lista i dane obok są z naszej bazy. Odpowiedź napiszesz, gdy
                rozmowa się wczyta.
              </p>
            </Notice>
          ) : (
            <>
              {claim && (
                <ClaimProgress thread={thread} onResult={onClaimResult} />
              )}
              {notices}
              <Conversation
                threadId={row.id}
                messages={conversation.messages}
                newIds={newIds}
                showAll={ui.showsWholeConversation === true}
                now={now}
              />
              {bottom()}
            </>
          )}
        </div>
        <div className="flex min-w-0 flex-col gap-4 text-sm">
          {showsReview && (
            <ReviewPanel
              details={draft.details}
              answer={draft.answer}
              salutation={thread.salutation}
              text={draft.text}
              proposalText={draft.proposalText}
            />
          )}
          {context}
        </div>
      </div>

      {isClaimOpen && claim && conversation.status === "OK" && (
        <AcceptClaimDialog
          thread={thread}
          claim={claim}
          lastMessageId={lastMessageId}
          ui={ui.claimDialog}
          limits={limits}
          salesCenter={links.salesCenter}
          onClose={() => {
            setIsClaimOpen(false);
            focus("claim");
          }}
          onResult={onClaimResult}
        />
      )}
    </article>
  );
}
