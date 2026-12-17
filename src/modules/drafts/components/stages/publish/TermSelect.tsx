"use client";

import { XIcon } from "lucide-react";
import IconButton from "@/components/admin/IconButton";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/admin/ui/select";
import { Label } from "@/components/ui/label";
import type { OptionList } from "@/modules/drafts/types";

/** One condition of sale from the Allegro account. An optional one is emptied with the button beside the list, never with an item such as "Brak". */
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
      <div className="flex items-center gap-2">
        <Select
          // An empty value shows the placeholder again.
          value={isGone ? "" : (value ?? "")}
          disabled={disabled || !options}
          onValueChange={(next) => {
            // Radix also tells about a value that is not on the list.
            if (next) onChange(next);
          }}
        >
          <SelectTrigger
            id={field}
            className="min-w-0"
            data-field={field}
            aria-describedby={isGone ? `${field}-note` : undefined}
          >
            <SelectValue
              placeholder={options ? "Wybierz" : "Brak listy z Allegro"}
            />
          </SelectTrigger>
          <SelectContent>
            {(options ?? []).map(({ id, name }) => (
              <SelectItem key={id} value={id}>
                {name}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
        {isOptional ? (
          <IconButton
            onClick={() => onChange(undefined)}
            title={`Wyczyść: ${label}`}
            disabled={disabled || !value}
            className="flex-shrink-0 text-primary disabled:cursor-default disabled:opacity-40"
          >
            <XIcon className="size-6" />
          </IconButton>
        ) : (
          // The place of the button, so all the lists of the section end at one line.
          <span aria-hidden className="size-6 flex-shrink-0" />
        )}
      </div>
      {isGone && (
        <p id={`${field}-note`} className="text-sm text-destructive">
          Wybranej wcześniej pozycji nie ma już na Allegro. Wybierz inną.
        </p>
      )}
    </div>
  );
}
