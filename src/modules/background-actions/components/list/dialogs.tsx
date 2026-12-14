"use client";

import {
  Check,
  ExternalLink,
  LoaderCircle,
  SkipForward,
  TriangleAlert,
} from "lucide-react";
import { type FormEvent, useState } from "react";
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
  onConfirm: () => void;
  onCloseAutoFocus: CloseFocus;
}) {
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
        <AlertDialogFooter>
          <Button type="button" onClick={onCancel} autoFocus>
            Nie zatrzymuj
          </Button>
          <Button type="button" variant="destructive" onClick={onConfirm}>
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
  onCancel,
  onConfirm,
  onCloseAutoFocus,
}: {
  item: ActionItem;
  check: ItemCheck;
  onCancel: () => void;
  onConfirm: () => void;
  onCloseAutoFocus: CloseFocus;
}) {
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
        <AlertDialogFooter className="sm:items-center">
          <ServiceLink check={check} item={item} variant="ghost" />
          <Button type="button" size="sm" onClick={onCancel} autoFocus>
            Anuluj
          </Button>
          <Button
            type="button"
            size="sm"
            variant="destructive"
            onClick={onConfirm}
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
  onCancel,
  onSubmit,
  onCloseAutoFocus,
}: {
  item: ActionItem;
  check: ItemCheck;
  onCancel: () => void;
  /** The text of the refusal, or null when the number was accepted. */
  onSubmit: (number: string) => Promise<string | null>;
  onCloseAutoFocus: CloseFocus;
}) {
  const field = check.number;
  const [value, setValue] = useState("");
  const [error, setError] = useState<string>();
  const [sending, setSending] = useState(false);
  if (!field) return null;

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    const number = value.replace(/\s/g, "");
    const problem = !number
      ? `Podaj ${field.label.toLowerCase()}.`
      : !new RegExp(field.pattern).test(number)
        ? `${field.label} ma ${field.format}. Sprawdź, czy przepisany jest cały.`
        : undefined;
    if (problem) return setError(problem);
    setSending(true);
    setError((await onSubmit(value.trim())) ?? undefined);
    setSending(false);
  };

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
              aria-invalid={Boolean(error)}
              aria-describedby="background-action-number-hint"
              className="tabular-nums"
            />
            <p
              id="background-action-number-hint"
              role={error ? "alert" : undefined}
              className={`text-sm ${error ? BAD : "text-muted-foreground"}`}
            >
              {error ?? field.format}
            </p>
          </div>
          <DialogFooter className="sm:items-center">
            <ServiceLink check={check} item={item} variant="ghost" />
            <Button type="button" size="sm" onClick={onCancel}>
              Anuluj
            </Button>
            <Button
              type="submit"
              size="sm"
              variant="important"
              disabled={sending}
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
