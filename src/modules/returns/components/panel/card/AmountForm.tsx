import type { Ref } from "react";
import { useId } from "react";
import { Input } from "@/components/admin/ui/input";
import { Label } from "@/components/ui/label";
import type { RefundSuggestion } from "@/modules/returns/refund-amount";
import { amountInput, moneyLabel, pairsLabel } from "./format";
import { linkButtonClass } from "./parts";

/**
 * "Do zwrotu": the suggestion of `suggestRefund` in the order it is built, and a way to change the sum. A changed sum
 * needs a reason, and the customer sees it in the e-mail.
 */
export default function AmountForm({
  suggestion,
  pairCount,
  hasDelivery,
  editing,
  amount,
  reason,
  ceiling,
  disabled,
  amountRef,
  onEdit,
  onUndo,
  onAmount,
  onReason,
}: {
  suggestion: RefundSuggestion;
  pairCount: number;
  hasDelivery: boolean;
  editing: boolean;
  amount: string;
  reason: string;
  /** The most that can be paid back, in grosze. */
  ceiling: number;
  disabled: boolean;
  amountRef: Ref<HTMLInputElement>;
  onEdit: () => void;
  onUndo: () => void;
  onAmount: (value: string) => void;
  onReason: (value: string) => void;
}) {
  const id = useId();
  return (
    <div className="flex flex-col gap-2">
      <div className="flex items-baseline justify-between gap-4">
        <span>Produkty ({pairsLabel(pairCount)})</span>
        <span>{moneyLabel(suggestion.products)}</span>
      </div>
      {hasDelivery && (
        <div className="flex items-baseline justify-between gap-4">
          <span>
            Dostawa{" "}
            <span className="text-sm text-muted-foreground">
              {suggestion.delivery > 0
                ? "(wraca całe zamówienie)"
                : "(nie oddajemy przy zwrocie części)"}
            </span>
          </span>
          <span>{moneyLabel(suggestion.delivery)}</span>
        </div>
      )}
      <div className="flex items-center justify-between gap-4 border-t pt-2 text-lg font-medium">
        <label htmlFor={`${id}-amount`}>Do zwrotu</label>
        {editing ? (
          <span className="relative w-36">
            <Input
              id={`${id}-amount`}
              ref={amountRef}
              inputMode="decimal"
              value={amount}
              disabled={disabled}
              onChange={(event) => onAmount(event.target.value)}
              className="pr-8 text-right text-base font-normal"
            />
            <span
              aria-hidden
              className="pointer-events-none absolute top-1/2 right-3 -translate-y-1/2 text-sm font-normal text-muted-foreground"
            >
              zł
            </span>
          </span>
        ) : (
          <output id={`${id}-amount`}>{moneyLabel(suggestion.total)}</output>
        )}
      </div>
      {editing ? (
        <>
          <div className="flex items-baseline justify-between gap-4 text-sm">
            <span className="text-muted-foreground">
              Podpowiedź: {amountInput(suggestion.total)} zł, najwyżej{" "}
              {amountInput(ceiling)} zł
            </span>
            <button
              type="button"
              className={linkButtonClass}
              disabled={disabled}
              onClick={onUndo}
            >
              Cofnij zmianę
            </button>
          </div>
          <div className="flex flex-col gap-1.5">
            <Label htmlFor={`${id}-reason`}>Powód zmiany</Label>
            <Input
              id={`${id}-reason`}
              value={reason}
              maxLength={200}
              disabled={disabled}
              placeholder="np. buty mają ślady noszenia"
              onChange={(event) => onReason(event.target.value)}
            />
            <span className="text-sm text-muted-foreground">
              Klient zobaczy go w e-mailu.
            </span>
          </div>
        </>
      ) : (
        <p className="text-right text-sm">
          <button
            type="button"
            className={linkButtonClass}
            disabled={disabled}
            onClick={onEdit}
          >
            Zmień kwotę
          </button>
        </p>
      )}
    </div>
  );
}
