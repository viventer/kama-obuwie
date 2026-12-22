"use client";

import {
  Calendar,
  LoaderCircle,
  Lock,
  Send,
  TriangleAlert,
  X,
} from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { Button } from "@/components/admin/ui/button";
import { Input } from "@/components/admin/ui/input";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { useAttachments } from "@/modules/customer-service/hooks/useAttachments";
import { useFocusRequest } from "@/modules/customer-service/hooks/useFocusRequest";
import { claimSubjectKey } from "@/modules/customer-service/proposalKeys";
import type {
  ClaimChoices,
  ClaimResolution,
  ReturnMethod,
} from "@/modules/customer-service/schemas";
import { unfilledFields } from "@/modules/customer-service/templateFields";
import type {
  AcceptClaimResult,
  ClaimView,
  ThreadMessage,
  ThreadView,
} from "@/modules/customer-service/types";
import type { AiLimits } from "@/server/ai/types";
import ClaimMessage, { type ClaimText, isEdited } from "./ClaimMessage";
import { lowerFirst, RESOLUTION_LABELS, RETURN_LABELS } from "./claimLabels";
import { usePageEnvironment } from "./environment";
import {
  dayOf,
  fileSize,
  groszeFromInput,
  money,
  shortDate,
  untilDay,
  weekdayDate,
} from "./format";
import { threadRefOf } from "./href";
import { Notice, Reason } from "./Notice";
import {
  AddFileButton,
  failureOf,
  NewMessageNotice,
  type SendFailure,
  SendFailureNotice,
} from "./sending";
import { BAD } from "./styles";
import type { PageUi } from "./ui";

const RESOLUTIONS: ClaimResolution[] = ["REFUND", "EXCHANGE", "PARTIAL_REFUND"];
const RETURN_METHODS: Exclude<ReturnMethod, "RETURN_NOT_REQUIRED">[] = [
  "RETURN_ALLEGRO_FREE_RETURN",
  "RETURN_REQUIRED_SELLER_LABEL",
  "RETURN_REQUIRED_CUSTOM",
];
const METHOD_DESCRIPTIONS: Record<
  Exclude<ReturnMethod, "RETURN_NOT_REQUIRED">,
  string
> = {
  RETURN_ALLEGRO_FREE_RETURN:
    "Kupujący sam generuje darmową etykietę. Tylko Allegro Smart! w okresie na odstąpienie.",
  RETURN_REQUIRED_SELLER_LABEL: "Dołączasz plik etykiety zwrotnej.",
  RETURN_REQUIRED_CUSTOM: "Kupujący odsyła sam, w treści podajemy adres.",
};
const FREE_RETURN_OFF =
  "Niedostępne: zamówienie bez Allegro Smart! albo po okresie na odstąpienie.";
const OUR_LABEL_NOTE =
  "Koszt odesłania reklamowanego towaru pokrywamy my (zasada „Reklamacja”). Etykietę tworzysz poza panelem i dołączasz plik.";
const DEBOUNCE_MS = 700;

const amountText = (grosze: number | null | undefined): string =>
  grosze ? (grosze / 100).toFixed(2).replace(".", ",") : "";

function useDebounced<T>(value: T, delay: number): T {
  const [debounced, setDebounced] = useState(value);
  useEffect(() => {
    const timer = setTimeout(() => setDebounced(value), delay);
    return () => clearTimeout(timer);
  }, [value, delay]);
  return debounced;
}

function Option({
  name,
  value,
  checked,
  disabled,
  onChange,
  label,
  description,
  describedBy,
}: {
  name: string;
  value: string;
  checked: boolean;
  disabled?: boolean;
  onChange: () => void;
  label: React.ReactNode;
  description?: string;
  describedBy?: string;
}) {
  return (
    <label
      className={`grid grid-cols-[auto_1fr] items-baseline gap-x-2 gap-y-0.5 rounded-xs px-1 py-1 text-sm has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-2 ${disabled ? "opacity-60" : "cursor-pointer hover:bg-foreground/10"}`}
    >
      <input
        type="radio"
        name={name}
        value={value}
        checked={checked}
        disabled={disabled}
        aria-describedby={describedBy}
        onChange={onChange}
      />
      <span>{label}</span>
      {description && (
        <span className="col-start-2 text-xs text-muted-foreground">
          {description}
        </span>
      )}
    </label>
  );
}

/**
 * "Uznaj reklamację". Nothing is chosen at the start (K11/K12 are checked here and again on the server); the message is
 * prepared only after the choices. The decision of the claim goes out with the message, never without a click.
 */
export default function AcceptClaimDialog({
  thread,
  claim,
  lastMessageId,
  ui,
  limits,
  salesCenter,
  onResult,
  onClose,
}: {
  thread: ThreadView;
  claim: ClaimView;
  lastMessageId: string;
  ui: NonNullable<PageUi["claimDialog"]> | undefined;
  limits: AiLimits;
  salesCenter: string;
  onResult: (result: AcceptClaimResult) => void;
  onClose: () => void;
}) {
  const { actions, now, afterAction } = usePageEnvironment();
  const { row } = thread;
  const ref = threadRefOf(row.id);
  const isOnlyDecision = claim.returnRequest?.isRequired === true;
  const label = useAttachments({ onlyPdf: true, max: 1 });
  const title = useRef<HTMLHeadingElement>(null);
  const defaultMethod: Exclude<ReturnMethod, "RETURN_NOT_REQUIRED"> =
    claim.isFreeReturnAvailable
      ? "RETURN_ALLEGRO_FREE_RETURN"
      : "RETURN_REQUIRED_SELLER_LABEL";

  const [resolution, setResolution] = useState<ClaimResolution | null>(
    ui?.choices?.resolution ?? null,
  );
  const [amount, setAmount] = useState(amountText(ui?.choices?.partialAmount));
  const [withReturn, setWithReturn] = useState(
    !isOnlyDecision && (ui?.withReturn ?? false),
  );
  const [method, setMethod] = useState<
    Exclude<ReturnMethod, "RETURN_NOT_REQUIRED">
  >(
    ui?.returnMethod && ui.returnMethod !== "RETURN_NOT_REQUIRED"
      ? ui.returnMethod
      : defaultMethod,
  );
  const [isD, setIsD] = useState(ui?.choices?.template === "D");
  const [previewLabel, setPreviewLabel] = useState(ui?.labelName ?? null);
  const [message, setMessage] = useState<ClaimText>({
    text: "",
    baseline: null,
  });
  const [errors, setErrors] = useState<{
    resolution?: string;
    amount?: string;
    label?: string;
    text?: string;
  }>({});
  const [isSending, setIsSending] = useState(false);
  const [failure, setFailure] = useState<SendFailure | null>(null);
  const [newMessages, setNewMessages] = useState<ThreadMessage[] | null>(null);
  const sendingRef = useRef(false);
  const focus = useFocusRequest();
  // After a refused "Wyślij" the focus goes to the first field to correct (mockup D, "Fokus po akcjach").
  const [errorFocus, setErrorFocus] = useState(0);
  useEffect(() => {
    if (errorFocus === 0) return;
    const dialog = document.querySelector('[role="dialog"]');
    dialog
      ?.querySelector<HTMLElement>(
        '[aria-describedby="resolution-error"], [aria-invalid="true"]',
      )
      ?.focus();
  }, [errorFocus]);

  const isDAllowed =
    !isOnlyDecision &&
    claim.daysFromDelivery !== null &&
    claim.daysFromDelivery >= 0 &&
    claim.daysFromDelivery <= 30;
  const returnMethod: ReturnMethod | null = isOnlyDecision
    ? null
    : withReturn
      ? method
      : "RETURN_NOT_REQUIRED";

  const debouncedAmount = useDebounced(amount, DEBOUNCE_MS);
  const amountOf = (text: string): number | null =>
    resolution === "PARTIAL_REFUND" ? groszeFromInput(text) : null;
  const amountProblem = (text: string): string | undefined => {
    if (resolution !== "PARTIAL_REFUND") return undefined;
    const grosze = groszeFromInput(text);
    if (grosze === null || grosze <= 0)
      return "Wpisz kwotę w złotych, np. 50,00.";
    if (claim.itemValue !== null && grosze > claim.itemValue)
      return `Najwyżej wartość pozycji: ${money(claim.itemValue)}.`;
    return undefined;
  };
  const choicesFor = (text: string): ClaimChoices | null => {
    if (!resolution || amountProblem(text)) return null;
    return {
      resolution,
      partialAmount: amountOf(text),
      returnMethod,
      template: isD ? "D" : "C",
    };
  };
  const choices = choicesFor(debouncedAmount);
  const liveChoices = choicesFor(amount);
  const subjectKey = choices ? claimSubjectKey(ref, choices) : null;
  const isChoiceSettled =
    choices !== null &&
    liveChoices !== null &&
    claimSubjectKey(ref, liveChoices) === subjectKey;

  // The text of other choices does not stay in the field: it is replaced, unless the person has changed it.
  const lastKey = useRef(subjectKey);
  useEffect(() => {
    if (lastKey.current === subjectKey) return;
    lastKey.current = subjectKey;
    setMessage((current) =>
      isEdited(current) ? current : { text: "", baseline: null },
    );
  }, [subjectKey]);

  function chooseResolution(next: ClaimResolution) {
    setResolution(next);
    setErrors((current) => ({ ...current, resolution: undefined }));
    if (next !== "REFUND") setIsD(false);
  }

  function toggleD() {
    if (isD) {
      setIsD(false);
      return;
    }
    setIsD(true);
    setResolution("REFUND");
    setWithReturn(true);
    setMethod(defaultMethod);
  }

  const refundAmount =
    resolution === "PARTIAL_REFUND" ? groszeFromInput(amount) : claim.itemValue;
  const refundText =
    refundAmount !== null &&
    refundAmount !== undefined &&
    resolution !== "EXCHANGE"
      ? money(refundAmount)
      : null;
  const delivered = thread.order?.shipment?.deliveredAt;
  const deliveredText = `Doręczono${delivered ? ` ${shortDate(delivered)}` : ""}, zgłoszono ${claim.daysFromDelivery} ${claim.daysFromDelivery === 1 ? "dzień" : "dni"} później.`;
  const missing = unfilledFields(message.text);
  const isRequest = withReturn && !isOnlyDecision;
  const due = claim.decisionDueAt ? dayOf(claim.decisionDueAt) : null;
  const reminderDay = claim.returnReminderDay;

  async function send(seenId: string) {
    if (sendingRef.current || failure?.isUnknown) return;
    const next: typeof errors = {};
    if (!resolution) next.resolution = "Wybierz rozwiązanie.";
    next.amount = amountProblem(amount);
    const file = label.files[0] ?? null;
    if (
      withReturn &&
      method === "RETURN_REQUIRED_SELLER_LABEL" &&
      !file &&
      !previewLabel
    )
      next.label = "Dołącz plik etykiety (PDF, do 2 MB).";
    if (message.text.trim() === "") next.text = "Wpisz treść wiadomości.";
    setErrors(next);
    if (Object.values(next).some(Boolean)) return setErrorFocus((n) => n + 1);
    if (!liveChoices || missing.length > 0) return;
    if (!isChoiceSettled) return;
    sendingRef.current = true;
    setIsSending(true);
    setFailure(null);
    const result = await actions
      .acceptClaim({
        threadId: row.id,
        choices: liveChoices,
        text: message.text,
        label:
          liveChoices.returnMethod === "RETURN_REQUIRED_SELLER_LABEL"
            ? file
            : null,
        proposal: message.baseline
          ? {
              subjectKey: message.baseline.key,
              n: message.baseline.n,
              edited: message.text.trim() !== message.baseline.text.trim(),
            }
          : null,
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
      return;
    }
    onResult(result.data);
  }

  const resolutionText = resolution
    ? `${lowerFirst(RESOLUTION_LABELS[resolution])}${refundText ? ` ${refundText}` : ""}`
    : null;
  const resolutionNode = resolutionText ?? (
    <span className="text-muted-foreground">rozwiązanie do wyboru</span>
  );

  const isBlocked = isSending || newMessages !== null;
  // After an unknown outcome the message may be in Allegro already: no second sending from here.
  const sendDisabled =
    isBlocked ||
    failure?.isUnknown === true ||
    missing.length > 0 ||
    (choices !== null && !isChoiceSettled);

  return (
    <Dialog open onOpenChange={(open) => !open && !isSending && onClose()}>
      <DialogContent
        className="max-h-[92vh] overflow-y-auto sm:max-w-5xl"
        onOpenAutoFocus={(event) => {
          event.preventDefault();
          title.current?.focus();
        }}
      >
        <DialogHeader>
          <DialogTitle ref={title} tabIndex={-1} className="outline-none">
            {isOnlyDecision ? "Uznaj reklamację: decyzja" : "Uznaj reklamację"}{" "}
            · {row.buyerLogin}, {row.topic}
          </DialogTitle>
          <DialogDescription>
            Kupujący oczekuje: {claim.expectation ?? "brak danych"}.
            {due && (
              <>
                {" "}
                Termin decyzji {weekdayDate(due)}
                {row.claim?.isUrgent && (
                  <>
                    ,{" "}
                    <span className={`font-medium ${BAD}`}>
                      {untilDay(due, now)}
                    </span>
                  </>
                )}
                .
              </>
            )}
          </DialogDescription>
        </DialogHeader>

        <div className="grid gap-5 md:grid-cols-2">
          <div className="space-y-4">
            {isDAllowed && (
              <div className="space-y-1">
                <Button
                  type="button"
                  variant={isD ? "important" : "default"}
                  aria-pressed={isD}
                  onClick={toggleD}
                >
                  Jak zwrot w 30 dni
                </Button>
                <p className="text-xs text-muted-foreground">
                  {deliveredText} Zaznaczy zwrot wpłaty i odesłanie, tekst z
                  szablonu D (wada do 30 dni, buty nieużywane).
                </p>
              </div>
            )}

            <fieldset className="min-w-0 space-y-1 border-0 p-0">
              <legend className="mb-1 text-sm font-medium">
                1. Rozwiązanie
              </legend>
              {RESOLUTIONS.map((kind) => (
                <Option
                  key={kind}
                  name="resolution"
                  value={kind}
                  checked={resolution === kind}
                  onChange={() => chooseResolution(kind)}
                  describedBy={
                    errors.resolution ? "resolution-error" : undefined
                  }
                  label={`${RESOLUTION_LABELS[kind]}${
                    kind === "REFUND" && claim.itemValue !== null
                      ? ` ${money(claim.itemValue)}`
                      : ""
                  }`}
                />
              ))}
              {resolution === "PARTIAL_REFUND" && (
                <div className="ml-6 space-y-1">
                  <label
                    htmlFor="partial-amount"
                    className="text-sm font-medium"
                  >
                    Kwota
                  </label>
                  <div className="flex items-center gap-2">
                    <Input
                      id="partial-amount"
                      inputMode="decimal"
                      placeholder="np. 50,00"
                      value={amount}
                      className="w-32"
                      aria-invalid={Boolean(
                        errors.amount ??
                          (amountProblem(amount) && amount !== ""),
                      )}
                      aria-describedby="partial-amount-help"
                      onChange={(event) => {
                        setAmount(event.target.value);
                        setErrors((current) => ({
                          ...current,
                          amount: undefined,
                        }));
                      }}
                    />
                    <span className="text-sm text-muted-foreground">zł</span>
                  </div>
                  <p
                    id="partial-amount-help"
                    role={
                      errors.amount || (amount !== "" && amountProblem(amount))
                        ? "alert"
                        : undefined
                    }
                    className={`text-xs ${errors.amount || (amount !== "" && amountProblem(amount)) ? "text-destructive" : "text-muted-foreground"}`}
                  >
                    {errors.amount ??
                      ((amount !== "" && amountProblem(amount)) ||
                        (claim.itemValue !== null
                          ? `Najwyżej wartość pozycji: ${money(claim.itemValue)}.`
                          : "Wpisz kwotę w złotych."))}
                  </p>
                </div>
              )}
              {errors.resolution && (
                <p
                  id="resolution-error"
                  role="alert"
                  className="text-[0.8125rem] text-destructive"
                >
                  {errors.resolution}
                </p>
              )}
            </fieldset>

            {isOnlyDecision ? (
              <p className="text-sm text-muted-foreground">
                Odesłanie już wysłane
                {claim.returnRequest?.method
                  ? `: ${lowerFirst(RETURN_LABELS[claim.returnRequest.method])}`
                  : ""}
                {claim.returnRequest?.sentAt
                  ? `, ${shortDate(claim.returnRequest.sentAt)}`
                  : ""}
                . Uznaj po otrzymaniu butów.
              </p>
            ) : (
              <fieldset className="min-w-0 space-y-1 border-0 p-0">
                <legend className="mb-1 text-sm font-medium">
                  2. Odesłanie butów
                </legend>
                <Option
                  name="return"
                  value="no"
                  checked={!withReturn}
                  onChange={() => {
                    setWithReturn(false);
                    setIsD(false);
                  }}
                  label="Nie prosimy o odesłanie (domyślnie)"
                  description="Buty zostają u kupującego. Decyzja idzie od razu."
                />
                <Option
                  name="return"
                  value="yes"
                  checked={withReturn}
                  onChange={() => setWithReturn(true)}
                  label="Prosimy o odesłanie"
                  description="Decyzja zawsze po otrzymaniu butów."
                />
                {withReturn && (
                  <div
                    role="radiogroup"
                    aria-label="Sposób odesłania"
                    className="ml-5 space-y-1 border-l pl-3"
                  >
                    {RETURN_METHODS.map((kind) => {
                      const isOff =
                        kind === "RETURN_ALLEGRO_FREE_RETURN" &&
                        !claim.isFreeReturnAvailable;
                      return (
                        <div key={kind}>
                          <Option
                            name="method"
                            value={kind}
                            checked={method === kind}
                            disabled={isOff}
                            onChange={() => setMethod(kind)}
                            label={`${RETURN_LABELS[kind]}${kind === defaultMethod ? " (domyślnie)" : ""}`}
                            description={
                              isOff
                                ? FREE_RETURN_OFF
                                : kind === "RETURN_REQUIRED_SELLER_LABEL" &&
                                    !claim.isFreeReturnAvailable
                                  ? OUR_LABEL_NOTE
                                  : METHOD_DESCRIPTIONS[kind]
                            }
                          />
                          {kind === "RETURN_REQUIRED_SELLER_LABEL" &&
                            method === kind && (
                              <div className="ml-6 space-y-1">
                                {label.files[0] || previewLabel ? (
                                  <span className="inline-flex items-center gap-1.5 rounded-xs border bg-background py-0.5 pr-1 pl-2 text-xs">
                                    {label.files[0]?.name ?? previewLabel}
                                    {label.files[0] && (
                                      <span className="text-muted-foreground">
                                        {fileSize(label.files[0].size)}
                                      </span>
                                    )}
                                    <button
                                      type="button"
                                      aria-label={`Usuń ${label.files[0]?.name ?? previewLabel}`}
                                      className="grid size-6 place-items-center rounded-xs hover:bg-foreground/15"
                                      onClick={() => {
                                        label.clear();
                                        setPreviewLabel(null);
                                      }}
                                    >
                                      <X aria-hidden className="size-3.5" />
                                    </button>
                                  </span>
                                ) : (
                                  <AddFileButton
                                    label="Dołącz etykietę (PDF, do 2 MB)"
                                    onlyPdf
                                    multiple={false}
                                    onAdd={(files) => {
                                      label.add(files);
                                      setErrors((current) => ({
                                        ...current,
                                        label: undefined,
                                      }));
                                    }}
                                  />
                                )}
                                {(errors.label ?? label.problem) && (
                                  <p
                                    role="alert"
                                    className="text-[0.8125rem] text-destructive"
                                  >
                                    {errors.label ?? label.problem}
                                  </p>
                                )}
                              </div>
                            )}
                        </div>
                      );
                    })}
                  </div>
                )}
              </fieldset>
            )}
          </div>

          <div className="space-y-3">
            {choices && subjectKey ? (
              <ClaimMessage
                key={subjectKey}
                threadId={row.id}
                subjectKey={subjectKey}
                choices={choices}
                initialProposal={
                  ui?.proposal?.subjectKey === subjectKey ? ui.proposal : null
                }
                limits={limits}
                value={message}
                onChange={(value) => {
                  setMessage(value);
                  setErrors((current) => ({ ...current, text: undefined }));
                }}
                isLocked={isBlocked}
                template={isD ? "D" : "C"}
                error={errors.text ?? null}
                hints={
                  <>
                    {missing.length > 0 && !errors.text && (
                      <p
                        role="status"
                        className="flex items-center gap-1 text-[0.8125rem] text-destructive"
                      >
                        <Lock aria-hidden className="size-3.5" />
                        Uzupełnij w tekście: {missing.join(", ")}. Bez tego nie
                        wyślemy.
                      </p>
                    )}
                    {!isRequest &&
                      refundText &&
                      missing.length === 0 &&
                      message.text !== "" &&
                      !message.text.includes(refundText) && (
                        <p
                          role="status"
                          className="flex items-center gap-1 text-[0.8125rem] text-muted-foreground"
                        >
                          <TriangleAlert aria-hidden className="size-3.5" />W
                          tekście nie ma kwoty {refundText}. Wysyłka działa,
                          sprawdź tekst.
                        </p>
                      )}
                  </>
                }
              />
            ) : (
              <div
                id="claim-text-empty"
                className="flex items-start gap-2 rounded-xs border border-dashed p-3 text-sm text-muted-foreground"
              >
                <p>
                  Wiadomość przygotujemy po wyborze rozwiązania
                  {isOnlyDecision ? "" : " i odesłania"}
                  {isDAllowed ? " albo po „Jak zwrot w 30 dni”" : ""}.
                </p>
              </div>
            )}

            <div className="rounded-xs border p-3 text-sm">
              <b>Do Allegro pójdzie po kliknięciu:</b>
              <ol className="mt-1 list-decimal space-y-0.5 pl-5">
                {isOnlyDecision ? (
                  <li>
                    <b>Decyzja:</b> uznanie, {resolutionNode}, z wiadomością
                    obok.
                  </li>
                ) : !withReturn ? (
                  <>
                    <li>
                      <b>„Nie prosimy o odesłanie”</b> z wiadomością obok.
                    </li>
                    <li>
                      <b>Decyzja:</b> uznanie, {resolutionNode}.
                    </li>
                  </>
                ) : (
                  <>
                    <li>
                      <b>Prośba o odesłanie:</b>{" "}
                      {lowerFirst(RETURN_LABELS[method])}
                      {method === "RETURN_REQUIRED_SELLER_LABEL"
                        ? " z plikiem etykiety"
                        : ""}
                      , z wiadomością obok.
                    </li>
                    <li className="text-muted-foreground">
                      Decyzja: nie teraz. Przypomnienie{" "}
                      {claim.isReturnTooLate || !reminderDay
                        ? "dziś"
                        : weekdayDate(reminderDay)}
                      , 7:00.
                    </li>
                  </>
                )}
              </ol>
              {resolution !== "EXCHANGE" && (
                <p className="mt-1 text-muted-foreground">
                  Pieniądze nie wychodzą. Zwrot wpłaty zrobisz osobno: „Zwróć
                  wpłatę” w wątku.
                </p>
              )}
            </div>
            {isRequest &&
              (claim.isReturnTooLate ? (
                <Notice
                  tone="bad"
                  role="status"
                  icon={<TriangleAlert aria-hidden className={BAD} />}
                >
                  <p>
                    <b>Przypomnienie wypada dziś</b>
                    {due
                      ? ` (2 dni robocze przed terminem ${weekdayDate(due)})`
                      : ""}
                    .
                  </p>
                  <p>
                    Buty mogą nie dotrzeć przed terminem, a brak decyzji w
                    terminie oznacza uznanie reklamacji.
                  </p>
                </Notice>
              ) : (
                reminderDay &&
                due && (
                  <Notice
                    tone="info"
                    icon={<Calendar aria-hidden className="size-4" />}
                  >
                    <p>
                      Decyzję wyślesz po otrzymaniu butów. Przypomnienie{" "}
                      {weekdayDate(reminderDay)} o 7:00, 2 dni robocze przed
                      terminem {shortDate(due)}.
                    </p>
                  </Notice>
                )
              ))}
          </div>
        </div>

        {newMessages && (
          <NewMessageNotice
            messages={newMessages}
            now={now}
            isBusy={isSending}
            onBack={() => setNewMessages(null)}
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

        <DialogFooter className="items-center">
          {missing.length > 0 && (
            <Reason icon={<Lock aria-hidden />}>
              Uzupełnij w tekście: {missing.join(", ")}.
            </Reason>
          )}
          <Button type="button" disabled={isSending} onClick={onClose}>
            Anuluj
          </Button>
          <Button
            type="button"
            variant="important"
            disabled={sendDisabled}
            aria-busy={isSending}
            onClick={() => void send(lastMessageId)}
          >
            {isSending ? (
              <>
                <LoaderCircle aria-hidden className="animate-spin" />
                Wysyłanie…
              </>
            ) : (
              <>
                <Send aria-hidden />
                {isRequest ? "Wyślij prośbę o odesłanie" : "Uznaj reklamację"}
              </>
            )}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
