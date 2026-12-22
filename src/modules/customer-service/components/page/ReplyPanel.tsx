"use client";

import {
  CircleStop,
  Info,
  LoaderCircle,
  Lock,
  Send,
  Sparkles,
} from "lucide-react";
import { useRef, useState } from "react";
import { Button } from "@/components/admin/ui/button";
import { Textarea } from "@/components/ui/textarea";
import AiProposalBar from "@/modules/ai/components/AiProposalBar";
import { useAttachments } from "@/modules/customer-service/hooks/useAttachments";
import type { ReplyDraft } from "@/modules/customer-service/hooks/useReplyDraft";
import { MESSAGE_MAX } from "@/modules/customer-service/schemas";
import { unfilledFields } from "@/modules/customer-service/templateFields";
import type {
  ThreadMessage,
  ThreadView,
} from "@/modules/customer-service/types";
import { usePageEnvironment } from "./environment";
import { Notice, Reason } from "./Notice";
import ProposalContent from "./ProposalContent";
import {
  AddFileButton,
  AttachedFiles,
  failureOf,
  NewMessageNotice,
  type SendFailure,
  SendFailureNotice,
} from "./sending";
import { ACCENT } from "./styles";
import type { PageUi } from "./ui";

const END_REQUEST_TEXT =
  "Dzień dobry,\n\nczy sprawa jest już wyjaśniona? Jeśli tak, prosimy o zakończenie dyskusji w Allegro.\n\nPozdrawiamy\nKama Obuwie";

export type SentInfo = {
  kind: "REPLY" | "END_REQUEST";
  sentAt: string;
  warnings: string[];
};

/**
 * The field of the reply with everything around it: the bar of F0, the files, sending. Sending cannot be pressed twice,
 * a failure keeps the text and the files, an unknown outcome offers no second try, and a new message of the buyer stops
 * the sending until the person has seen it.
 */
export default function ReplyPanel({
  thread,
  draft,
  lastMessageId,
  ui,
  salesCenter,
  focus,
  onSent,
  extraActions,
}: {
  thread: ThreadView;
  draft: ReplyDraft;
  lastMessageId: string;
  ui: PageUi;
  salesCenter: string;
  focus: (name: string) => void;
  onSent: (info: SentInfo) => void;
  /** After "Wyślij": in a claim "Uznaj reklamację…". */
  extraActions?: React.ReactNode;
}) {
  const { actions, now, afterAction } = usePageEnvironment();
  const { row } = thread;
  const { control } = draft;
  const attachments = useAttachments({});

  const canEnd =
    thread.canRequestEnd && row.source === "ISSUES" && row.tab === "DISPUTES";
  const [endText, setEndText] = useState<string | null>(
    ui.endRequestText ?? null,
  );
  const isEnd = endText !== null;
  const [isManual, setIsManual] = useState(false);
  const hasBar = draft.subjectKey !== null && !isManual && !isEnd;
  const text = isEnd ? endText : draft.text;
  const setText = isEnd ? setEndText : draft.setText;

  const [isSending, setIsSending] = useState(false);
  const [failure, setFailure] = useState<SendFailure | null>(
    ui.sendError ? { message: ui.sendError, isUnknown: false } : null,
  );
  const [newMessages, setNewMessages] = useState<ThreadMessage[] | null>(
    ui.sendResult?.status === "NEW_MESSAGE" ? ui.sendResult.messages : null,
  );
  const [fieldError, setFieldError] = useState<string | null>(null);
  const sendingRef = useRef(false);

  // K20: while the person has to choose a variant or answer questions there is no text, so there is nothing to send.
  const isAwaitingChoice =
    hasBar &&
    (draft.answer?.kind === "QUESTIONS" ||
      draft.answer?.kind === "VARIANT_CHOICE");
  const missing = unfilledFields(text);
  const isBlocked = isSending || newMessages !== null;
  const isBusy = control.state === "GENERATING" || control.state === "FIXING";
  const hasVersion = control.versions.length > 0;

  async function send(seenId: string) {
    if (sendingRef.current || failure?.isUnknown || isAwaitingChoice) return;
    if (text.trim() === "") {
      setFieldError("Wpisz treść odpowiedzi.");
      focus("text");
      return;
    }
    if (missing.length > 0) {
      focus("text");
      return;
    }
    setFieldError(null);
    setFailure(null);
    sendingRef.current = true;
    setIsSending(true);
    const result = await actions
      .sendMessage({
        threadId: thread.row.id,
        kind: isEnd ? "END_REQUEST" : "REPLY",
        text,
        attachments: attachments.files,
        proposal: isEnd || isManual ? null : draft.proposalForSend(),
        lastSeenMessageId: seenId,
      })
      .catch(() => null);
    sendingRef.current = false;
    setIsSending(false);
    afterAction();
    if (!result?.ok || result.data.status === "UNKNOWN_OUTCOME") {
      setFailure(failureOf(result));
      focus("retry");
      return;
    }
    if (result.data.status === "NEW_MESSAGE") {
      setNewMessages(result.data.messages);
      focus("back");
      return;
    }
    attachments.clear();
    draft.reset();
    onSent({
      kind: isEnd ? "END_REQUEST" : "REPLY",
      sentAt: result.data.sentAt,
      warnings: result.data.warnings,
    });
  }

  function goManual() {
    setIsManual(true);
    draft.setText("");
    focus("text");
  }

  function backToProposal() {
    setIsManual(false);
    if (draft.text === "" && draft.proposalText)
      draft.setText(draft.proposalText);
  }

  const proposalContent = (
    <ProposalContent
      draft={draft}
      details={draft.details}
      tab={row.tab}
      answers={thread.answers}
      onManual={goManual}
    />
  );

  return (
    <div className="flex flex-col gap-2">
      {draft.pending && !isEnd && (
        <Notice
          tone="info"
          icon={<Sparkles aria-hidden className={ACCENT} />}
          actions={
            <Button
              type="button"
              onClick={() => {
                draft.insertPending();
                focus("text");
              }}
            >
              Wstaw propozycję
            </Button>
          }
        >
          <p>Propozycja AI jest gotowa. Wstawienie zastąpi Twój tekst.</p>
        </Notice>
      )}

      {hasBar && (
        <div className="flex flex-col gap-2">
          <AiProposalBar proposal={control} label="Przygotuj odpowiedź">
            {() => proposalContent}
          </AiProposalBar>
        </div>
      )}

      {isEnd && (
        <>
          <p className="flex items-center gap-2 text-sm font-medium">
            <Send aria-hidden className="size-4" />
            Prośba o zakończenie dyskusji
          </p>
          <p className="flex items-start gap-1.5 text-[0.8125rem] text-muted-foreground">
            <Info aria-hidden className="mt-0.5 size-4 shrink-0" />
            <span>
              Kupujący dostanie prośbę o zakończenie (typ{" "}
              <span className="font-mono">END_REQUEST</span>). Treść możesz
              zmienić.{" "}
              <button
                type="button"
                onClick={() => {
                  setEndText(null);
                  focus("text");
                }}
                className="rounded-xs text-foreground underline underline-offset-[3px]"
              >
                Zwykła odpowiedź
              </button>
            </span>
          </p>
        </>
      )}

      {isManual && draft.subjectKey !== null && (
        <p className="text-[0.8125rem] text-muted-foreground">
          Piszesz bez propozycji AI.{" "}
          <button
            type="button"
            onClick={backToProposal}
            className="rounded-xs text-foreground underline underline-offset-[3px]"
          >
            Wróć do propozycji
          </button>
        </p>
      )}

      {!isAwaitingChoice && (
        <>
          <label htmlFor={`text-${row.id}`} className="sr-only">
            Odpowiedź do {row.buyerLogin}
          </label>
          <Textarea
            id={`text-${row.id}`}
            data-focus="text"
            value={text}
            maxLength={MESSAGE_MAX}
            readOnly={isBlocked || (hasBar && isBusy && hasVersion)}
            placeholder={
              hasBar && isBusy && !hasVersion
                ? "Możesz pisać, propozycja nie nadpisze tekstu"
                : "Napisz odpowiedź"
            }
            aria-invalid={fieldError !== null}
            aria-describedby={fieldError ? `text-error-${row.id}` : undefined}
            className="min-h-40"
            onChange={(event) => {
              setText(event.target.value);
              setFieldError(null);
            }}
          />
          {fieldError && (
            <p
              id={`text-error-${row.id}`}
              role="alert"
              className="text-[0.8125rem] text-destructive"
            >
              {fieldError}
            </p>
          )}
          <AttachedFiles
            files={attachments.files}
            onRemove={attachments.remove}
          />
          {attachments.problem && (
            <p role="alert" className="text-[0.8125rem] text-destructive">
              {attachments.problem}
            </p>
          )}
        </>
      )}

      {newMessages && (
        <NewMessageNotice
          messages={newMessages}
          now={now}
          isBusy={isSending}
          onBack={() => {
            setNewMessages(null);
            focus("text");
          }}
          onForce={() => {
            const seen = newMessages.at(-1)?.id ?? lastMessageId;
            setNewMessages(null);
            void send(seen);
          }}
        />
      )}
      {failure && !newMessages && (
        <SendFailureNotice
          failure={failure}
          salesCenter={salesCenter}
          isBusy={isSending}
          onRetry={() => void send(lastMessageId)}
        />
      )}

      <div className="flex flex-wrap items-center gap-2">
        {canEnd && !isEnd && (
          <Button
            type="button"
            variant="ghost"
            data-focus="end"
            onClick={() => {
              setEndText(END_REQUEST_TEXT);
              focus("text");
            }}
          >
            <CircleStop aria-hidden />
            Poproś o zakończenie
          </Button>
        )}
        {!isAwaitingChoice && (
          <>
            <AddFileButton onAdd={attachments.add} focusName="add-file" />
            <span className="ml-auto text-xs text-muted-foreground tabular-nums">
              {text.length} / {MESSAGE_MAX}
            </span>
          </>
        )}
      </div>

      <div className="flex flex-wrap items-center gap-2">
        {!isAwaitingChoice && missing.length > 0 && (
          <Reason id={`send-reason-${row.id}`} icon={<Lock aria-hidden />}>
            Uzupełnij w tekście: {missing.join(", ")}. Bez tego nie wyślemy.
          </Reason>
        )}
        {!isAwaitingChoice && (
          <SendButton
            thread={thread}
            isEnd={isEnd}
            isSending={isSending}
            isDisabled={
              isSending ||
              newMessages !== null ||
              failure?.isUnknown === true ||
              (hasBar && isBusy) ||
              missing.length > 0
            }
            describedBy={
              missing.length > 0 ? `send-reason-${row.id}` : undefined
            }
            onSend={() => void send(lastMessageId)}
          />
        )}
        {extraActions}
      </div>
      {thread.claim && !thread.claim.decision && (
        <p className="text-xs text-muted-foreground">
          Odrzucić reklamację można tylko w Allegro.
        </p>
      )}
    </div>
  );
}

function SendButton({
  thread,
  isEnd,
  isSending,
  isDisabled,
  describedBy,
  onSend,
}: {
  thread: ThreadView;
  isEnd: boolean;
  isSending: boolean;
  isDisabled: boolean;
  describedBy: string | undefined;
  onSend: () => void;
}) {
  const content = isSending ? (
    <>
      <LoaderCircle aria-hidden className="animate-spin" />
      Wysyłanie…
    </>
  ) : (
    <>
      <Send aria-hidden />
      {isEnd ? "Wyślij prośbę o zakończenie" : "Wyślij"}
    </>
  );
  const isClaimToDecide = thread.claim && !thread.claim.decision;
  return (
    <Button
      type="button"
      data-focus="send"
      variant={isClaimToDecide ? "default" : "important"}
      disabled={isDisabled}
      aria-describedby={describedBy}
      aria-busy={isSending}
      onClick={onSend}
    >
      {isClaimToDecide && !isSending && !isEnd ? (
        <>
          <Send aria-hidden />
          {thread.claim?.returnRequest ? "Wyślij" : "Wyślij tylko wiadomość"}
        </>
      ) : (
        content
      )}
    </Button>
  );
}
