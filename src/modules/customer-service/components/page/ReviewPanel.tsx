"use client";

import { Check, TriangleAlert } from "lucide-react";
import { cn } from "@/lib/utils";
import type { ReplyAnswer } from "@/modules/customer-service/hooks/useReplyDraft";
import type {
  ReplyVersionDetails,
  Salutation,
} from "@/modules/customer-service/types";
import {
  type ReviewState,
  reviewSalutation,
  reviewValues,
  type SalutationRow,
} from "./review";
import { BAD, GOOD } from "./styles";

const STATE_TEXT: Record<ReviewState, string> = {
  AFTER_CHOICE: "po wyborze wariantu",
  IN_TEXT: "w tekście",
  MISSING: "brak w tekście",
  NOT_USED: "nie w tym wariancie",
};

const SALUTATION_TEXT: Record<SalutationRow["state"], string> = {
  NOT_USED: "nie użyto",
  OTHER: "inna niż",
  CHECK: "sprawdź",
  DEFAULT: "forma domyślna",
};

function Row({
  name,
  value,
  state,
  source,
  isWarning,
  isMuted,
  extra,
}: {
  name: string;
  value: string;
  state: string;
  source: string;
  isWarning: boolean;
  isMuted: boolean;
  extra?: string;
}) {
  const isGood = !isWarning && !isMuted;
  return (
    <li
      className={cn(
        "grid grid-cols-[1fr_auto] gap-x-2 gap-y-0.5 border-t py-1.5 text-[0.8125rem] first:border-t-0",
        isMuted && "opacity-70",
      )}
    >
      <span>
        <span className="text-xs text-muted-foreground">{name}</span>
        <br />
        <span className="font-medium">{value}</span>
        {extra && (
          <span className="font-normal text-muted-foreground"> {extra}</span>
        )}
      </span>
      <span
        className={cn(
          "inline-flex items-center gap-1 self-start text-xs",
          isWarning && BAD,
          isGood && GOOD,
          isMuted && "text-muted-foreground",
        )}
      >
        {isWarning && <TriangleAlert aria-hidden className="size-3.5" />}
        {isGood && <Check aria-hidden className="size-3.5" />}
        {state}
      </span>
      <span className="col-span-2 text-xs text-muted-foreground">{source}</span>
    </li>
  );
}

/**
 * "Do sprawdzenia": what code put in the text and whether it is still there, and the form of address. It is worked out
 * from the text in the field on every change, so deleting a value shows at once. A missing value is only a warning.
 */
export default function ReviewPanel({
  details,
  answer,
  salutation,
  text,
  proposalText,
}: {
  details: ReplyVersionDetails | null;
  answer: ReplyAnswer | null;
  salutation: Salutation;
  text: string;
  proposalText: string | null;
}) {
  const isChoice = answer?.kind === "VARIANT_CHOICE";
  const rows = details
    ? reviewValues(details.values, proposalText, text, isChoice)
    : [];
  const showsSalutation = !isChoice && text.trim() !== "";
  const form = showsSalutation ? reviewSalutation(salutation, text) : null;
  if (rows.length === 0 && !form) return null;
  return (
    <section aria-labelledby="review-title">
      <h3 id="review-title" className="mb-1 text-sm font-medium">
        Do sprawdzenia
      </h3>
      <ul className="list-none">
        {rows.map((row) => (
          <Row
            key={row.field}
            name={row.name}
            value={row.value}
            state={STATE_TEXT[row.state]}
            source={
              row.state === "MISSING"
                ? `${row.source}. Usunięte przy edycji: tylko ostrzeżenie, wysyłka działa.`
                : row.source
            }
            isWarning={row.state === "MISSING"}
            isMuted={row.state === "AFTER_CHOICE" || row.state === "NOT_USED"}
          />
        ))}
        {form && (
          <Row
            name="Zwracanie się"
            value={
              {
                PANI: "Pani",
                PAN: "Pan",
                PANSTWO: "Państwo",
              }[form.form]
            }
            extra={form.used === null ? "(tekst bez formy)" : undefined}
            state={
              form.state === "OTHER"
                ? `${SALUTATION_TEXT.OTHER} ${{ PANI: "Pani", PAN: "Pan", PANSTWO: "Państwo" }[form.form]}`
                : SALUTATION_TEXT[form.state]
            }
            source={form.explanation}
            isWarning={form.state === "OTHER" || form.state === "CHECK"}
            isMuted={form.state === "NOT_USED"}
          />
        )}
      </ul>
    </section>
  );
}
