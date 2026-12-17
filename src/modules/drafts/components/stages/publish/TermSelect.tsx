"use client";

import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/admin/ui/select";
import { Label } from "@/components/ui/label";
import type { OptionList } from "@/modules/drafts/types";

/** Radix does not take an empty value. */
const NONE = "none";

/** One condition of sale from the Allegro account. */
export default function TermSelect({
  field,
  label,
  options,
  value,
  isOptional = false,
  disabled,
  onChange,
}: {
  field: string;
  label: string;
  /** Null while Allegro does not answer. */
  options: OptionList | null;
  value: string | undefined;
  isOptional?: boolean;
  disabled: boolean;
  onChange: (value: string | undefined) => void;
}) {
  const isGone = Boolean(
    value && options && !options.some(({ id }) => id === value),
  );
  return (
    <div className="flex flex-col gap-1.5">
      <Label htmlFor={field}>{label}</Label>
      <Select
        value={isGone ? "" : (value ?? (isOptional ? NONE : ""))}
        disabled={disabled || !options}
        onValueChange={(next) => {
          // Radix also tells about a value that is not on the list.
          if (next) onChange(next === NONE ? undefined : next);
        }}
      >
        <SelectTrigger
          id={field}
          data-field={field}
          aria-describedby={isGone ? `${field}-note` : undefined}
        >
          <SelectValue
            placeholder={options ? "Wybierz" : "Brak listy z Allegro"}
          />
        </SelectTrigger>
        <SelectContent>
          {isOptional && <SelectItem value={NONE}>Brak</SelectItem>}
          {(options ?? []).map(({ id, name }) => (
            <SelectItem key={id} value={id}>
              {name}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
      {isGone && (
        <p id={`${field}-note`} className="text-sm text-destructive">
          Wybranej wcześniej pozycji nie ma już na Allegro. Wybierz inną.
        </p>
      )}
    </div>
  );
}
