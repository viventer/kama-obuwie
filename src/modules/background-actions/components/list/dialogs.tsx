"use client";

import {
  Check,
  ExternalLink,
  LoaderCircle,
  SkipForward,
  TriangleAlert,
} from "lucide-react";
import { type FormEvent, useEffect, useRef, useState } from "react";
import {
  AlertDialog,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { countLabel, ITEM_FORMS } from "@/modules/background-actions/format";
import type {
  ActionItem,
  ActionSummary,
  ItemCheck,
} from "@/server/background-actions/types";
import { BAD, fullName, GOOD, SPIN, tally } from "./status";

/** Called when a dialog closes, to put the focus where the person works next. */
type CloseFocus = (event: Event) => void;

/**
 * A decision sent from a window: once at a time (a second click while it is on its way is ignored), and a refusal of
 * the server stays in the window instead of closing it. The window is closed by its owner when the decision is accepted.
 */
function useDecision(run: () => Promise<string | null>) {
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string>();
  const inFlight = useRef(false);
  const start = async () => {
    if (inFlight.current) return;
    inFlight.current = true;
    setSending(true);
    setError(undefined);
    const refusal = await run();
    if (refusal) {
      setError(refusal);
      setSending(false);
      inFlight.current = false;
    }
  };
  return { sending, error, start };
}

/** What happened to the item while the window was open (K18): the window stays, but it can only be closed. */
function Notice({ text }: { text: string }) {
  return (
    <p
      role="alert"
      className="flex items-start gap-2 rounded-xs border bg-muted px-3 py-2 text-sm"
    >
      <TriangleAlert className={`mt-0.5 size-4 shrink-0 ${BAD}`} aria-hidden />
      {text}
    </p>
  );
}

const Refusal = ({ text }: { text: string }) => (
  <p role="alert" className={`text-sm ${BAD}`}>
    {text}
  </p>
);

/**
 * When the notice appears the submit button is gone for good, so the focus moves to the close button, unless the
 * person types somewhere in the window.
 */
function useNoticeFocus(
  notice: string | undefined,
  submit: React.RefObject<HTMLButtonElement | null>,
  close: React.RefObject<HTMLButtonElement | null>,
) {
  useEffect(() => {
    if (notice && document.activeElement === submit.current)
      close.current?.focus();
  }, [notice, submit, close]);
}

/** Spec §3.4: a stop skips what waits. The words "Wykonane i będące w toku zostaną" are the point of the window. */
export function StopDialog({
  action,
  title,
  itemNoun = ITEM_FORMS,
  onCancel,
  onConfirm,
  onCloseAutoFocus,
}: {
  action: ActionSummary;
  title: string;
  /** "zamówienie", "zamówienia", "zamówień": what the counts below count. */
  itemNoun?: readonly [one: string, few: string, many: string];
  onCancel: () => void;
  /** The text of the refusal, or null when the stop was accepted. */
  onConfirm: () => Promise<string | null>;
  onCloseAutoFocus: CloseFocus;
}) {
  const decision = useDecision(onConfirm);
  const numbers = tally(action);
  const items = (count: number) => countLabel(count, itemNoun);
  return (
    <AlertDialog open onOpenChange={(open) => !open && onCancel()}>
      <AlertDialogContent onCloseAutoFocus={onCloseAutoFocus}>
        <AlertDialogHeader>
          <AlertDialogTitle>Zatrzymać: {title}?</AlertDialogTitle>
          <AlertDialogDescription asChild>
            <div className="space-y-3 text-foreground">
              <p>
                <b className="font-medium">Wykonane i będące w toku zostaną.</b>{" "}
                Pominiemy tylko to, co czeka.
              </p>
              <ul className="space-y-1">
                <li className="flex items-center gap-2">
                  <Check className={`size-4 ${GOOD}`} aria-hidden />
                  Gotowe: {items(numbers.done)}
                </li>
                <li className="flex items-center gap-2">
                  <LoaderCircle className="size-4" aria-hidden />W toku,
                  dokończą się: {items(numbers.running)}
                </li>
                <li className="flex items-center gap-2">
                  <SkipForward className="size-4" aria-hidden />
                  Pominięte: {items(numbers.waiting)}
                </li>
              </ul>
              <p>Pominięte możesz uruchomić później.</p>
            </div>
          </AlertDialogDescription>
        </AlertDialogHeader>
        {decision.error && <Refusal text={decision.error} />}
        <AlertDialogFooter>
          <Button type="button" onClick={onCancel} autoFocus>
            Nie zatrzymuj
          </Button>
          <Button
            type="button"
            variant="destructive"
            disabled={decision.sending}
            onClick={decision.start}
          >
            Zatrzymaj
          </Button>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}

const ServiceLink = ({
  check,
  item,
  variant,
}: {
  check: ItemCheck;
  item: ActionItem;
  variant: "ghost" | "important";
}) => (
  <Button asChild size="sm" variant={variant}>
    <a href={check.serviceHref} target="_blank" rel="noreferrer">
      {check.serviceLabel}
      <ExternalLink aria-hidden />
      <span className="sr-only"> (nowa karta), {fullName(item)}</span>
    </a>
  </Button>
);

export { ServiceLink };

/** "Nie wykonało się, ponów" when a repeat can cost money or make a duplicate. */
export function RepeatRiskDialog({
  item,
  check,
  notice,
  onCancel,
  onConfirm,
  onCloseAutoFocus,
}: {
  /** The item as it was when the window opened. */
  item: ActionItem;
  check: ItemCheck;
  /** The item changed in the background: the window can only be closed. */
  notice?: string;
  onCancel: () => void;
  /** The text of the refusal, or null when the retry was accepted. */
  onConfirm: () => Promise<string | null>;
  onCloseAutoFocus: CloseFocus;
}) {
  const decision = useDecision(onConfirm);
  const submit = useRef<HTMLButtonElement>(null);
  const close = useRef<HTMLButtonElement>(null);
  useNoticeFocus(notice, submit, close);
  return (
    <AlertDialog open onOpenChange={(open) => !open && onCancel()}>
      <AlertDialogContent onCloseAutoFocus={onCloseAutoFocus}>
        <AlertDialogHeader>
          <AlertDialogTitle>Ponowić: {fullName(item)}?</AlertDialogTitle>
          <AlertDialogDescription asChild>
            <div className="flex gap-3 text-foreground">
              <TriangleAlert className={`size-6 shrink-0 ${BAD}`} aria-hidden />
              <div className="space-y-1">
                <p className="font-medium">{check.repeatRisk}</p>
                <p>
                  Najpierw sprawdź {check.serviceIn ?? "w usłudze"}, czy
                  operacja już się nie wykonała. Zapiszemy, kto ponowił.
                </p>
              </div>
            </div>
          </AlertDialogDescription>
        </AlertDialogHeader>
        {notice && <Notice text={notice} />}
        {!notice && decision.error && <Refusal text={decision.error} />}
        <AlertDialogFooter className="sm:items-center">
          <ServiceLink check={check} item={item} variant="ghost" />
          <Button
            ref={close}
            type="button"
            size="sm"
            onClick={onCancel}
            autoFocus
          >
            {notice ? "Zamknij" : "Anuluj"}
          </Button>
          <Button
            ref={submit}
            type="button"
            size="sm"
            variant="destructive"
            disabled={decision.sending || Boolean(notice)}
            onClick={decision.start}
          >
            Nie wykonało się, ponów
          </Button>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}

/**
 * "Wykonało się" with the number from the service. Empty and badly formed numbers are refused here; whether the service
 * knows the number is decided by the server, and its answer stays in the window (the item does not change).
 */
export function NumberDialog({
  item,
  check,
  notice,
  onCancel,
  onSubmit,
  onCloseAutoFocus,
}: {
  /** The item as it was when the window opened. */
  item: ActionItem;
  check: ItemCheck;
  /** The item changed in the background: the typed number stays, but the window can only be closed. */
  notice?: string;
  onCancel: () => void;
  /** The text of the refusal, or null when the number was accepted. */
  onSubmit: (number: string) => Promise<string | null>;
  onCloseAutoFocus: CloseFocus;
}) {
  const field = check.number;
  const [value, setValue] = useState("");
  const [error, setError] = useState<string>();
  const [sending, setSending] = useState(false);
  const inFlight = useRef(false);
  const submitButton = useRef<HTMLButtonElement>(null);
  const closeButton = useRef<HTMLButtonElement>(null);
  useNoticeFocus(notice, submitButton, closeButton);
  if (!field) return null;

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    if (inFlight.current || notice) return;
    const number = value.replace(/\s/g, "");
    const problem = !number
      ? `Podaj ${field.label.toLowerCase()}.`
      : !new RegExp(field.pattern).test(number)
        ? `${field.label} ma ${field.format}. Sprawdź, czy przepisany jest cały.`
        : undefined;
    if (problem) return setError(problem);
    inFlight.current = true;
    setSending(true);
    const refusal = (await onSubmit(value.trim())) ?? undefined;
    setError(refusal);
    setSending(false);
    inFlight.current = false;
    // The disabled submit button lost the focus; a refusal sends the person back to the number.
    if (refusal) document.getElementById("background-action-number")?.focus();
  };
  // The notice says it already: a refusal of the same change under the field would repeat it.
  const shownError = notice ? undefined : error;

  return (
    <Dialog open onOpenChange={(open) => !open && onCancel()}>
      <DialogContent
        showCloseButton={false}
        onCloseAutoFocus={onCloseAutoFocus}
        onOpenAutoFocus={(event) => {
          event.preventDefault();
          document.getElementById("background-action-number")?.focus();
        }}
      >
        <form onSubmit={submit} className="flex flex-col gap-4" noValidate>
          <DialogHeader>
            <DialogTitle>Wykonało się: {fullName(item)}</DialogTitle>
            <DialogDescription>
              Przepisz {field.label.toLowerCase()}{" "}
              {check.serviceFrom ?? "z usługi"}. {field.hint}
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-2">
            <Label htmlFor="background-action-number">{field.label}</Label>
            <Input
              id="background-action-number"
              inputMode="numeric"
              autoComplete="off"
              value={value}
              onChange={(event) => setValue(event.target.value)}
              aria-invalid={Boolean(shownError)}
              aria-describedby="background-action-number-hint"
              className="tabular-nums"
            />
            <p
              id="background-action-number-hint"
              role={shownError ? "alert" : undefined}
              className={`text-sm ${shownError ? BAD : "text-muted-foreground"}`}
            >
              {shownError ?? field.format}
            </p>
          </div>
          {notice && <Notice text={notice} />}
          <DialogFooter className="sm:items-center">
            <ServiceLink check={check} item={item} variant="ghost" />
            <Button
              ref={closeButton}
              type="button"
              size="sm"
              onClick={onCancel}
            >
              {notice ? "Zamknij" : "Anuluj"}
            </Button>
            <Button
              ref={submitButton}
              type="submit"
              size="sm"
              variant="important"
              disabled={sending || Boolean(notice)}
            >
              {sending && <LoaderCircle className={SPIN} aria-hidden />}
              Zapisz
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
