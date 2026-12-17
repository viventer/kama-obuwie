"use client";

import { useState } from "react";
import { Input } from "@/components/admin/ui/input";
import { Label } from "@/components/ui/label";
import type { StageField } from "@/modules/drafts/stages";

/** Up to 5 digits of złoty and 2 of grosze, with a comma. */
const PRICE = /^\d{0,5}(,\d{0,2})?$/;

const format = (value: number | null) =>
  value === null
    ? ""
    : Number.isInteger(value)
      ? String(value)
      : value.toFixed(2).replace(".", ",");
const parse = (text: string) =>
  text === "" || text === "," ? null : Number(text.replace(",", "."));

export default function PriceField({
  field,
  label,
  value,
  disabled,
  hint,
  error,
  onChange,
}: {
  field: StageField;
  label: string;
  value: number | null;
  disabled: boolean;
  hint?: string;
  error?: string;
  onChange: (value: number | null) => void;
}) {
  // The typed text stays, e.g. "12,", while it means the saved number.
  const [typed, setTyped] = useState(() => format(value));
  const text = parse(typed) === value ? typed : format(value);
  return (
    <div className="flex flex-col gap-1.5">
      <Label htmlFor={field}>{label}</Label>
      <div className="flex items-center gap-2">
        <Input
          id={field}
          data-field={field}
          inputMode="decimal"
          autoComplete="off"
          value={text}
          disabled={disabled}
          aria-invalid={Boolean(error)}
          aria-describedby={`${field}-note`}
          onChange={(event) => {
            const next = event.target.value.replace(".", ",").trim();
            if (!PRICE.test(next)) return;
            setTyped(next);
            if (parse(next) !== value) onChange(parse(next));
          }}
        />
        <span className="text-sm">zł</span>
      </div>
      <p
        id={`${field}-note`}
        className={`text-sm ${error ? "text-destructive" : "text-muted-foreground"}`}
      >
        {error ?? hint}
      </p>
    </div>
  );
}
