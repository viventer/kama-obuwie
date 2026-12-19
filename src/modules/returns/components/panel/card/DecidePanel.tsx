import { useEffect, useId, useMemo, useRef, useState } from "react";
import { Button } from "@/components/admin/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import {
  approveReturnAction,
  confirmTransferRefundAction,
  holdReturnAction,
  rejectReturnAction,
  sendNewCodeAction,
} from "@/modules/returns/actions";
import { suggestRefund } from "@/modules/returns/refund-amount";
import type { RejectionReason, ReturnCard } from "@/modules/returns/schemas";
import AmountForm from "./AmountForm";
import BankDetails from "./BankDetails";
import { type CardView, getParcelMoves } from "./card-view";
import { HoldForm, REJECTION_TEXTS, RejectForm } from "./DecisionForms";
import { amountInput, dayLabel, moneyLabel, parseAmount } from "./format";
import PairsForm from "./PairsForm";
import { buildPairs, toReturnedLines } from "./pairs";
import { Body, Busy, Foot, linkButtonClass, Notice } from "./parts";
import { History, Parcels, Track } from "./Summary";
import type { CardActions } from "./useCardActions";

/**
 * The decision about a parcel: what came, the amount, then approve, hold or reject. The employee sees the exact amount
 * on the button before money moves. For cash on delivery the button says that the transfer was already made.
 */
export default function DecidePanel({
  card,
  view,
  actions,
  now,
  onBackToCode,
}: {
  card: ReturnCard;
  view: CardView;
  actions: CardActions;
  now: Date;
  /** Set when the decisions are behind "new code" (an expired code, no code). */
  onBackToCode?: () => void;
}) {
  const { return: storeReturn, order } = card;
  const { perform, pending } = actions;
  const disabled = pending !== null;
  const cod = order.payment === "COD";
  const returnId = storeReturn.id;
  const fieldId = useId();

  const initial = useMemo(() => buildPairs(card.lines), [card.lines]);
  const [pairs, setPairs] = useState(initial.open);
  const [here, setHere] = useState(false);
  const [editing, setEditing] = useState(false);
  const [amount, setAmount] = useState("");
  const [changeReason, setChangeReason] = useState("");
  const [sub, setSub] = useState<"hold" | "reject" | null>(null);
  const [holdText, setHoldText] = useState("");
  const [rejectReason, setRejectReason] = useState<RejectionReason | null>(
    null,
  );
  const [rejectText, setRejectText] = useState("");
  const amountField = useRef<HTMLInputElement>(null);
  const focusAmount = useRef(false);
  const subForm = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (focusAmount.current && editing) {
      focusAmount.current = false;
      amountField.current?.focus();
      amountField.current?.select();
    }
  }, [editing]);

  useEffect(() => {
    if (sub) {
      subForm.current
        ?.querySelector<HTMLElement>("textarea, [role=combobox]")
        ?.focus();
    }
  }, [sub]);

  const returned = toReturnedLines(pairs);
  const suggestion = suggestRefund(card.lines, returned, order.delivery);
  const total = editing ? parseAmount(amount) : suggestion.total;
  const changed = editing && total !== null && total !== suggestion.total;
  const availableProducts = card.lines.reduce(
    (sum, line) => sum + line.price * Math.max(0, line.ordered - line.refunded),
    0,
  );
  const ceiling = Math.min(order.maxRefund, availableProducts + order.delivery);

  const parcelAtHand = view.needsParcelAtHand ? here : true;
  const awaitingParcel = view.needsParcelAtHand && !here;

  const problem = (() => {
    if (ceiling <= 0) return "Brak wpłaty do zwrotu.";
    if (returned.length === 0) return "Zaznacz buty, które przyszły.";
    if (!total || total <= 0) return "Wpisz kwotę większą od zera.";
    if (total > ceiling)
      return `Można zwrócić najwyżej ${moneyLabel(ceiling)}.`;
    if (changed && changeReason.trim().length < 3) {
      return "Wpisz powód zmiany kwoty.";
    }
    return null;
  })();

  const toggle = (key: string, field: "arrived" | "restock") => {
    setPairs((all) =>
      all.map((pair) =>
        pair.key === key ? { ...pair, [field]: !pair[field] } : pair,
      ),
    );
    // The suggestion follows the pairs, so a typed amount no longer fits.
    if (field === "arrived") setEditing(false);
  };

  const startEditing = (reason = "") => {
    focusAmount.current = true;
    setAmount(amountInput(suggestion.total));
    setChangeReason(reason);
    setEditing(true);
  };

  const approve = () =>
    perform("approve", () =>
      (cod ? confirmTransferRefundAction : approveReturnAction)({
        returnId,
        parcelAtHand,
        lines: returned,
        amount: total ?? 0,
        changeReason: changed ? changeReason.trim() : undefined,
      }),
    );

  const decide = async (done: () => Promise<boolean>) => {
    if (await done()) setSub(null);
  };

  const { sentAt } = getParcelMoves(storeReturn);
  const status = storeReturn.status;

  const hint =
    problem ??
    (awaitingParcel
      ? "Zaznacz, że masz paczkę, albo poczekaj na status „Dostarczony”."
      : cod
        ? `Kliknij dopiero po zrobieniu przelewu na ${moneyLabel(total ?? 0)}. Tego nie da się cofnąć.`
        : "Pieniądze wyśle Przelewy24. Klient dostanie e-mail.");

  return (
    <>
      <Body>
        {status === "HELD" && storeReturn.hold && (
          <Notice kind="warn">
            <b className="font-medium">
              Zwrot wstrzymany {dayLabel(storeReturn.hold.at)}.
            </b>{" "}
            Klient dostał e-mail: „{storeReturn.hold.text}”
          </Notice>
        )}
        {(status === "CREATED" || status === "SENT") && (
          <Notice kind="warn">
            <b className="font-medium">Paczka jeszcze nie dotarła.</b>{" "}
            {sentAt
              ? `Klient nadał ją ${dayLabel(sentAt)}.`
              : "Klient jeszcze jej nie nadał."}{" "}
            Statusy odświeżamy o 12:00, 14:00 i 16:00.
          </Notice>
        )}
        {(status === "EXPIRED" || storeReturn.problem === "NO_CODE") && (
          <Notice kind="warn">
            <b className="font-medium">
              {status === "EXPIRED" ? "Kod wygasł." : "InPost nie wydał kodu."}
            </b>{" "}
            Zatwierdź albo odrzuć zwrot tylko wtedy, gdy paczka jest u Ciebie.
          </Notice>
        )}
        <Track card={card} />
        <Parcels card={card} now={now} />
        {onBackToCode && (
          <p className="text-sm">
            Paczka jednak nie przyszła?{" "}
            <button
              type="button"
              className={linkButtonClass}
              disabled={disabled}
              onClick={onBackToCode}
            >
              Wróć do nowego kodu
            </button>
          </p>
        )}
        {status === "CREATED" && view.canNewCode && (
          <p className="text-sm">
            Klient się pomylił albo kod nie działa?{" "}
            <button
              type="button"
              className={linkButtonClass}
              disabled={disabled}
              onClick={() =>
                perform("code", () => sendNewCodeAction({ returnId }))
              }
            >
              <Busy
                busy={pending === "code"}
                label="Wyślij nowy kod"
                text="Tworzymy kod…"
              />
            </button>
          </p>
        )}
        <PairsForm
          pairs={pairs}
          paid={initial.paid}
          note={storeReturn.description}
          disabled={disabled}
          onArrived={(key) => toggle(key, "arrived")}
          onRestock={(key) => toggle(key, "restock")}
        />
        <AmountForm
          suggestion={suggestion}
          pairCount={returned.reduce((sum, line) => sum + line.quantity, 0)}
          hasDelivery={order.delivery > 0}
          editing={editing}
          amount={amount}
          reason={changeReason}
          ceiling={ceiling}
          disabled={disabled}
          amountRef={amountField}
          onEdit={() => startEditing()}
          onUndo={() => {
            setEditing(false);
            setChangeReason("");
          }}
          onAmount={setAmount}
          onReason={setChangeReason}
        />
        <History card={card} />
      </Body>
      <Foot>
        {sub ? (
          <div ref={subForm} className="flex flex-col gap-3">
            {sub === "hold" ? (
              <HoldForm
                text={holdText}
                busy={pending === "hold"}
                disabled={disabled}
                onText={setHoldText}
                onBack={() => setSub(null)}
                onSubmit={() =>
                  decide(() =>
                    perform("hold", () =>
                      holdReturnAction({
                        returnId,
                        parcelAtHand,
                        text: holdText.trim(),
                      }),
                    ),
                  )
                }
              />
            ) : (
              <RejectForm
                card={card}
                reason={rejectReason}
                message={rejectText}
                busy={pending === "reject"}
                disabled={disabled}
                onReason={(reason) => {
                  setRejectReason(reason);
                  setRejectText(REJECTION_TEXTS[reason]);
                }}
                onMessage={setRejectText}
                onBack={() => setSub(null)}
                onLower={() => {
                  setSub(null);
                  startEditing(REJECTION_TEXTS.DAMAGED_OR_WORN);
                }}
                onSubmit={() =>
                  rejectReason &&
                  decide(() =>
                    perform("reject", () =>
                      rejectReturnAction({
                        returnId,
                        parcelAtHand,
                        reason: rejectReason,
                        message: rejectText.trim(),
                      }),
                    ),
                  )
                }
              />
            )}
          </div>
        ) : (
          <>
            {view.needsParcelAtHand && (
              <label
                htmlFor={`${fieldId}-here`}
                className="flex cursor-pointer items-center gap-2 text-sm"
              >
                <Checkbox
                  id={`${fieldId}-here`}
                  checked={here}
                  disabled={disabled}
                  onCheckedChange={(checked) => setHere(checked === true)}
                />
                Mam tę paczkę u siebie
              </label>
            )}
            {cod && (
              <BankDetails
                account={storeReturn.bankAccount}
                orderNumber={storeReturn.orderNumber}
                total={total}
              />
            )}
            {view.canApprove && (
              <>
                <Button
                  variant="important"
                  className="h-11 text-base"
                  disabled={disabled || awaitingParcel || problem !== null}
                  onClick={approve}
                >
                  <Busy
                    busy={pending === "approve"}
                    label={
                      cod
                        ? "Wpłata została zwrócona"
                        : `Zatwierdź i zwróć ${total && !problem ? moneyLabel(total) : "wpłatę"}`
                    }
                    text="Zapisujemy…"
                  />
                </Button>
                <p
                  aria-live="polite"
                  className={
                    problem
                      ? "text-center text-sm text-destructive"
                      : "text-center text-sm text-muted-foreground"
                  }
                >
                  {hint}
                </p>
              </>
            )}
            {!awaitingParcel && (
              <div className="flex justify-center gap-2">
                {view.canHold && (
                  <Button
                    variant="ghost"
                    disabled={disabled}
                    onClick={() => setSub("hold")}
                  >
                    Wstrzymaj
                  </Button>
                )}
                {view.canReject && (
                  <Button
                    variant="ghost"
                    className="text-destructive"
                    disabled={disabled}
                    onClick={() => setSub("reject")}
                  >
                    Odrzuć zwrot
                  </Button>
                )}
              </div>
            )}
          </>
        )}
      </Foot>
    </>
  );
}
