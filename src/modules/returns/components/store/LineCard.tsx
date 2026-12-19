"use client";

import Link from "next/link";
import type { KeyboardEventHandler } from "react";
import { Checkbox } from "@/components/ui/checkbox";
import { Label } from "@/components/ui/label";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import { cn } from "@/lib/utils";
import {
  CUSTOMER_REASON_LABELS,
  type CustomerOrder,
  type CustomerReason,
} from "@/modules/returns/schemas";
import { TEXT_LINK } from "./Contact";
import { quantityKey, reasonKey, type Selection } from "./form-logic";
import { pairs, zloty } from "./format";
import { ReportedText, sizeLabel, Thumb } from "./parts";

const REASONS = Object.keys(CUSTOMER_REASON_LABELS) as CustomerReason[];

export const editButtonId = (lineItemId: string) => `edit-${lineItemId}`;
export const reasonItemId = (lineItemId: string, reason: CustomerReason) =>
  `reason-${lineItemId}-${reason}`;

export type KeyGuard = {
  onKeyDown: KeyboardEventHandler;
  onKeyUp: KeyboardEventHandler;
};

/**
 * One product of the order: the tick, the number of pairs, the reason, and what already happened to its other pairs.
 * The list of reasons folds after a click, not after an arrow key: the arrows change the answer of a radio group, so
 * folding on them would take the list away while the customer is still moving through it.
 */
export default function LineCard({
  item,
  selection,
  expanded,
  errors,
  tickInvalid,
  guard,
  onToggle,
  onChange,
  onPicked,
  onReopen,
}: {
  item: CustomerOrder["items"][number];
  selection: Selection | undefined;
  expanded: boolean;
  errors: Record<string, string>;
  /** Nothing is ticked: the first product carries the error. */
  tickInvalid: boolean;
  guard: KeyGuard;
  onToggle: (on: boolean) => void;
  /** The answer changed, by click or by arrow. */
  onChange: (patch: Partial<Selection>) => void;
  /** A click or Space on an answer: the place to fold the list. */
  onPicked: (patch: Partial<Selection>) => void;
  onReopen: () => void;
}) {
  const { lineItemId, available } = item;
  const quantityError = errors[quantityKey(lineItemId)];
  const reasonError = errors[reasonKey(lineItemId)];
  const hasError = Boolean(quantityError || reasonError);
  const folded = Boolean(selection?.quantity && selection.reason && !expanded);

  const head = (
    <>
      <Thumb src={item.thumbnail} className={available ? "" : "opacity-50"} />
      <span className="grow">
        <span className="block font-medium">{item.name}</span>
        <span className="text-sm text-muted-foreground">
          {[sizeLabel(item.size), zloty(item.price)]
            .filter(Boolean)
            .join(" · ")}
          {item.ordered > 1 ? ` · ${pairs(item.ordered)}` : ""}
        </span>
      </span>
    </>
  );

  const reported = item.reported.map((entry) => (
    <div
      key={`${entry.returnId}-${entry.state}`}
      className="flex flex-wrap justify-between gap-x-4 gap-y-1 border-t px-3 py-2 text-[0.9375rem] leading-snug"
    >
      <span>
        <ReportedText
          entry={entry}
          pairsLabel={available ? pairs(entry.quantity) : undefined}
        />
      </span>
      {entry.state === "CODE" && (
        <Link
          href={`/info/returns/form/done/${entry.returnId}`}
          prefetch={false}
          className={TEXT_LINK}
        >
          Pokaż kod
        </Link>
      )}
    </div>
  ));

  if (available === 0) {
    return (
      <li className="rounded-xs border-2 border-dashed">
        <div className="flex items-center gap-3 p-3">{head}</div>
        {reported}
      </li>
    );
  }

  return (
    <li
      className={cn(
        "rounded-xs border-2 bg-card transition-colors",
        selection && "border-brand",
        hasError && "border-destructive",
      )}
    >
      <div className="flex items-center gap-3 p-3">
        <Checkbox
          id={`line-${lineItemId}`}
          checked={Boolean(selection)}
          onCheckedChange={(checked) => onToggle(checked === true)}
          aria-invalid={tickInvalid}
          aria-describedby={tickInvalid ? "none-error" : undefined}
          className="size-6 border-2 [&_svg]:size-5"
        />
        <Label
          htmlFor={`line-${lineItemId}`}
          className="grow cursor-pointer gap-3 text-base leading-normal font-normal"
        >
          {head}
        </Label>
      </div>
      {reported}
      {selection &&
        (folded ? (
          <div className="flex flex-wrap justify-between gap-x-4 gap-y-1 border-t px-3 py-2 text-[0.9375rem] leading-snug">
            <span>
              {available > 1 && selection.quantity
                ? `${pairs(selection.quantity)} · `
                : ""}
              Powód:{" "}
              {selection.reason === "NONE"
                ? "nie podano"
                : selection.reason && CUSTOMER_REASON_LABELS[selection.reason]}
            </span>
            <button
              type="button"
              id={editButtonId(lineItemId)}
              className={TEXT_LINK}
              onClick={onReopen}
            >
              Zmień
            </button>
          </div>
        ) : (
          <div className="grid gap-4 px-3 pt-1 pb-3">
            {available > 1 && (
              <div className="grid gap-2">
                <span
                  id={`quantity-label-${lineItemId}`}
                  className="font-medium"
                >
                  Ile par zwracasz?
                </span>
                <RadioGroup
                  value={selection.quantity ? String(selection.quantity) : ""}
                  onValueChange={(value) =>
                    onChange({ quantity: Number(value) })
                  }
                  onKeyDown={guard.onKeyDown}
                  onKeyUp={guard.onKeyUp}
                  aria-labelledby={`quantity-label-${lineItemId}`}
                  aria-invalid={Boolean(quantityError)}
                  aria-describedby={
                    quantityError ? `quantity-error-${lineItemId}` : undefined
                  }
                  className="flex flex-wrap gap-2"
                >
                  {Array.from(
                    { length: available },
                    (_, index) => index + 1,
                  ).map((count) => (
                    <Label
                      key={count}
                      htmlFor={`quantity-${lineItemId}-${count}`}
                      className="min-h-11 min-w-20 cursor-pointer justify-center rounded-xs border border-foreground/35 px-3.5 text-[0.9375rem] leading-snug font-normal hover:bg-primary/25 has-focus-visible:ring-[3px] has-focus-visible:ring-ring/50 has-data-[state=checked]:border-primary has-data-[state=checked]:bg-primary has-data-[state=checked]:text-white"
                    >
                      <RadioGroupItem
                        id={`quantity-${lineItemId}-${count}`}
                        value={String(count)}
                        className="sr-only"
                        onClick={() => onPicked({ quantity: count })}
                      />
                      {pairs(count)}
                    </Label>
                  ))}
                </RadioGroup>
                {quantityError && (
                  <p
                    id={`quantity-error-${lineItemId}`}
                    className="text-sm text-destructive"
                  >
                    {quantityError}
                  </p>
                )}
              </div>
            )}
            <div className="grid gap-1">
              <span id={`reason-label-${lineItemId}`} className="font-medium">
                Dlaczego je zwracasz?
              </span>
              {reasonError && (
                <p
                  id={`reason-error-${lineItemId}`}
                  className="text-sm text-destructive"
                >
                  {reasonError}
                </p>
              )}
              <RadioGroup
                value={selection.reason ?? ""}
                onValueChange={(value) =>
                  onChange({ reason: value as CustomerReason })
                }
                onKeyDown={guard.onKeyDown}
                onKeyUp={guard.onKeyUp}
                aria-labelledby={`reason-label-${lineItemId}`}
                aria-invalid={Boolean(reasonError)}
                aria-describedby={
                  reasonError ? `reason-error-${lineItemId}` : undefined
                }
                className="-mx-3 gap-0 sm:grid-flow-col sm:grid-rows-6 sm:justify-start sm:gap-x-4"
              >
                {REASONS.map((reason) => (
                  <Label
                    key={reason}
                    htmlFor={reasonItemId(lineItemId, reason)}
                    className="min-h-11 cursor-pointer gap-3 px-3 py-1.5 text-base leading-snug font-normal hover:bg-primary/25"
                  >
                    <RadioGroupItem
                      id={reasonItemId(lineItemId, reason)}
                      value={reason}
                      className="size-5 border-2 border-foreground/55"
                      onClick={() => onPicked({ reason })}
                    />
                    {CUSTOMER_REASON_LABELS[reason]}
                  </Label>
                ))}
              </RadioGroup>
            </div>
          </div>
        ))}
      {selection?.reason === "DAMAGED" && (
        <div className="border-t px-3 py-2 text-[0.9375rem] leading-snug">
          Wolisz naprawę lub wymianę? Zamiast zwrotu złóż{" "}
          <Link href="/info/complaints" className={TEXT_LINK}>
            reklamację
          </Link>
          .
        </div>
      )}
    </li>
  );
}
