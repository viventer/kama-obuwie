import { useId } from "react";
import { Button } from "@/components/admin/ui/button";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/admin/ui/select";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import {
  asksAboutParcel,
  REJECTION_REASON_LABELS,
  type RejectionReason,
  type ReturnCard,
} from "@/modules/returns/schemas";
import { Busy, linkButtonClass, Notice } from "./parts";

/** What the customer reads after a rejection. The employee can change it. */
export const REJECTION_TEXTS: Record<RejectionReason, string> = {
  NOT_OUR_SHOES:
    "W paczce znaleźliśmy buty, które nie pochodzą z naszego sklepu.",
  EMPTY_PARCEL:
    "W paczce, która do nas dotarła, nie było wszystkich butów ze zgłoszenia.",
  DAMAGED_OR_WORN: "Buty mają ślady noszenia albo uszkodzenia.",
  OTHER_ORDER:
    "W paczce znaleźliśmy buty z innego zamówienia. Nic się nie stało, pieniądze oddamy za właściwe zamówienie.",
  OTHER: "",
};

/** "Wstrzymaj zwrot": a reason the customer reads. Nothing happens to the money or the stock. */
export function HoldForm({
  text,
  busy,
  disabled,
  onText,
  onBack,
  onSubmit,
}: {
  text: string;
  busy: boolean;
  disabled: boolean;
  onText: (value: string) => void;
  onBack: () => void;
  onSubmit: () => void;
}) {
  const id = useId();
  return (
    <>
      <h3 className="font-medium">Wstrzymaj zwrot</h3>
      <div className="flex flex-col gap-1.5">
        <Label htmlFor={`${id}-hold`}>Co trzeba wyjaśnić?</Label>
        <Textarea
          id={`${id}-hold`}
          value={text}
          maxLength={300}
          disabled={disabled}
          placeholder="np. W paczce znaleźliśmy inne buty niż w zgłoszeniu."
          onChange={(event) => onText(event.target.value)}
        />
        <span className="text-sm text-muted-foreground">
          Klient zobaczy to w e-mailu. Pieniądze i stan się nie zmienią.
        </span>
      </div>
      <div className="flex justify-end gap-2">
        <Button variant="ghost" disabled={disabled} onClick={onBack}>
          Wróć
        </Button>
        <Button
          variant="important"
          disabled={disabled || text.trim().length < 3}
          onClick={onSubmit}
        >
          <Busy
            busy={busy}
            label="Wstrzymaj i wyślij e-mail"
            text="Wysyłamy…"
          />
        </Button>
      </div>
    </>
  );
}

/** "Odrzuć zwrot": the reason is required and the customer reads the message. Money and stock stay as they are. */
export function RejectForm({
  card,
  reason,
  message,
  busy,
  disabled,
  onReason,
  onMessage,
  onBack,
  onLower,
  onSubmit,
}: {
  card: ReturnCard;
  reason: RejectionReason | null;
  message: string;
  busy: boolean;
  disabled: boolean;
  onReason: (reason: RejectionReason) => void;
  onMessage: (value: string) => void;
  onBack: () => void;
  /** Leaves the rejection for a lower amount. */
  onLower: () => void;
  onSubmit: () => void;
}) {
  const id = useId();
  // The customer said that other shoes came: the mistake may be ours (spec §3.6).
  const otherShoes = card.return.items.some(
    ({ reason }) => reason === "DIFFERENT",
  );
  return (
    <>
      <h3 className="font-medium">Odrzuć zwrot</h3>
      {otherShoes && (
        <Notice kind="warn">
          <b className="font-medium">Klient zgłosił, że przyszły inne buty.</b>{" "}
          Sprawdź, czy to nie nasza pomyłka.
        </Notice>
      )}
      <div className="flex flex-col gap-1.5">
        <Label htmlFor={`${id}-reason`}>Powód</Label>
        <Select
          value={reason ?? undefined}
          disabled={disabled}
          onValueChange={(value) => onReason(value as RejectionReason)}
        >
          <SelectTrigger id={`${id}-reason`} className="w-full">
            <SelectValue placeholder="Wybierz powód" />
          </SelectTrigger>
          <SelectContent className="z-[120]">
            {Object.entries(REJECTION_REASON_LABELS).map(([value, label]) => (
              <SelectItem key={value} value={value}>
                {label}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>
      {reason && (
        <>
          {reason === "DAMAGED_OR_WORN" && (
            <Notice kind="info">
              <b className="font-medium">Możesz też obniżyć kwotę.</b> Przy
              zwrocie zgłoszonym w ciągu 14 dni to bezpieczniejsze niż pełna
              odmowa.{" "}
              <button
                type="button"
                className={linkButtonClass}
                disabled={disabled}
                onClick={onLower}
              >
                Obniż kwotę
              </button>
            </Notice>
          )}
          {reason === "OTHER_ORDER" && (
            <Notice kind="info">
              <b className="font-medium">
                Pieniądze za właściwe zamówienie zwróć ręcznie w panelu
                Przelewy24.
              </b>{" "}
              Popraw też ręcznie stan magazynowy tych butów. Ten zwrot nic tu
              nie zmieni.
            </Notice>
          )}
          <div className="flex flex-col gap-1.5">
            <Label htmlFor={`${id}-message`}>Wiadomość do klienta</Label>
            <Textarea
              id={`${id}-message`}
              value={message}
              maxLength={300}
              disabled={disabled}
              onChange={(event) => onMessage(event.target.value)}
            />
            <span className="text-sm text-muted-foreground">
              {asksAboutParcel(reason)
                ? "E-mail zapyta też klienta, czy odesłać paczkę do niego, czy na inny adres."
                : "Klient zobaczy ją w e-mailu."}
            </span>
          </div>
        </>
      )}
      <div className="flex justify-end gap-2">
        <Button variant="ghost" disabled={disabled} onClick={onBack}>
          Wróć
        </Button>
        <Button
          variant="destructive"
          disabled={disabled || !reason || message.trim().length < 3}
          onClick={onSubmit}
        >
          <Busy busy={busy} label="Odrzuć i wyślij e-mail" text="Wysyłamy…" />
        </Button>
      </div>
    </>
  );
}
