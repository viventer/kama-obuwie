import { Checkbox } from "@/components/ui/checkbox";
import { cn } from "@/lib/utils";
import { CUSTOMER_REASON_LABELS } from "@/modules/returns/schemas";
import { dayLabel, moneyLabel } from "./format";
import type { PaidPair, Pair } from "./pairs";
import { SizeTag, Thumb } from "./Summary";

/** "para 2 z 3" when the order has more pairs of this product, otherwise nothing. */
const nth = (ordered: number, index: number) =>
  ordered > 1 ? `, para ${index + 1} z ${ordered}` : "";

function PairRow({
  pair,
  index,
  disabled,
  onArrived,
  onRestock,
}: {
  pair: Pair;
  index: number;
  disabled: boolean;
  onArrived: () => void;
  onRestock: () => void;
}) {
  const { line, arrived, restock, key, declared } = pair;
  return (
    <li
      className={cn(
        "grid grid-cols-[1rem_2.5rem_minmax(0,1fr)_auto] items-center gap-x-3 gap-y-1 px-3 py-2.5",
        !arrived && "text-muted-foreground",
      )}
    >
      <Checkbox
        id={`${key}-arrived`}
        checked={arrived}
        disabled={disabled}
        onCheckedChange={onArrived}
        aria-label={`Przyszła: ${line.name}${line.size ? ` ${line.size}` : ""}${nth(line.ordered, index)}`}
      />
      <span className={cn(!arrived && "opacity-60")}>
        <Thumb line={line} />
      </span>
      <label htmlFor={`${key}-arrived`} className="min-w-0">
        <span className="font-medium">
          {line.name}
          <SizeTag size={line.size} />
          {nth(line.ordered, index)}
        </span>
        {declared && line.reason && (
          <span className="block text-sm text-muted-foreground">
            {CUSTOMER_REASON_LABELS[line.reason]}
          </span>
        )}
      </label>
      <span>{moneyLabel(line.price)}</span>
      {arrived && (
        <label
          htmlFor={`${key}-restock`}
          className="col-start-3 col-end-[-1] mt-1 flex cursor-pointer items-center gap-2 text-sm text-foreground"
        >
          <Checkbox
            id={`${key}-restock`}
            checked={restock}
            disabled={disabled}
            onCheckedChange={onRestock}
          />
          {restock ? (
            "Wraca na stan"
          ) : (
            <span>
              <b className="font-medium">Nie wraca na stan.</b> Kwota się nie
              zmienia.
            </span>
          )}
        </label>
      )}
    </li>
  );
}

/**
 * "Co przyszło?": one row per pair. The reported pairs come first, then the ones the customer did not report, then the
 * pairs an earlier return already paid back.
 */
export default function PairsForm({
  pairs,
  paid,
  note,
  disabled,
  onArrived,
  onRestock,
}: {
  pairs: Pair[];
  paid: PaidPair[];
  note: string | undefined;
  disabled: boolean;
  onArrived: (key: string) => void;
  onRestock: (key: string) => void;
}) {
  const indexOf = (key: string) => Number(key.split(":").pop());
  const reported = pairs.filter(({ declared }) => declared);
  const others = pairs.filter(({ declared }) => !declared);
  const row = (pair: Pair) => (
    <PairRow
      key={pair.key}
      pair={pair}
      index={indexOf(pair.key)}
      disabled={disabled}
      onArrived={() => onArrived(pair.key)}
      onRestock={() => onRestock(pair.key)}
    />
  );
  return (
    <div className="flex flex-col gap-2">
      <h3 className="font-medium">Co przyszło?</h3>
      <div className="rounded-xs border">
        <ul className="divide-y">{reported.map(row)}</ul>
        {others.length > 0 && (
          <>
            <p className="border-t bg-card/60 px-3 py-2 text-[0.8125rem] text-muted-foreground">
              Klient nie zgłosił, zaznacz, jeśli też przyszły
            </p>
            <ul className="divide-y">{others.map(row)}</ul>
          </>
        )}
        {paid.length > 0 && (
          <ul className="divide-y border-t">
            {paid.map(({ key, line, refundedAt }) => (
              <li
                key={key}
                className="grid grid-cols-[1rem_2.5rem_minmax(0,1fr)_auto] items-center gap-x-3 px-3 py-2.5 text-muted-foreground"
              >
                <span />
                <span className="opacity-60">
                  <Thumb line={line} />
                </span>
                <span className="min-w-0">
                  <span className="font-medium">
                    {line.name}
                    <SizeTag size={line.size} />
                    {nth(line.ordered, indexOf(key))}
                  </span>
                  <span className="block text-sm">
                    Wpłata zwrócona
                    {refundedAt ? ` ${dayLabel(refundedAt)}` : ""}
                  </span>
                </span>
                <span>{moneyLabel(line.price)}</span>
              </li>
            ))}
          </ul>
        )}
      </div>
      {note && (
        <p className="text-sm">
          <span className="text-muted-foreground">Klient napisał:</span> „{note}
          ”
        </p>
      )}
    </div>
  );
}
