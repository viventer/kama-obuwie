"use client";

import { useState } from "react";
import { Input } from "@/components/admin/ui/input";
import {
  ToggleGroup,
  ToggleGroupItem,
} from "@/components/admin/ui/toggle-group";
import { cn } from "@/lib/utils";
import { MultipleSearchBox } from "@/modules/catalog/components/form/MultipleSearchSelect";
import { SingleSearchBox } from "@/modules/catalog/components/form/SingleSearchSelect";
import type { AllegroProductParameter } from "@/modules/catalog/schemas";
import type { ParameterValue } from "./categoryValues";

/** A longer list is searched instead of being shown as chips. */
const MAX_CHIPS = 12;

type ControlProps = {
  id: string;
  parameter: AllegroProductParameter;
  value: ParameterValue | undefined;
  onChange(value: ParameterValue): void;
  disabled: boolean;
  /** Of a list or a text field, not of the chips, which wrap at the row's width. */
  className?: string;
};

export default function ParameterControl(props: ControlProps) {
  const { id, parameter, value, onChange, disabled, className } = props;
  if (parameter.type !== "dictionary") return <TextValue {...props} />;

  const chosen = (Array.isArray(value) ? value : [value])
    .filter((one) => one !== undefined && one !== "")
    .map(String);
  // A value Allegro no longer lists is still shown, so it can be seen and removed.
  const values = [
    ...new Set([
      ...(parameter.dictionary ?? []).map((one) => one.value),
      ...chosen,
    ]),
  ];
  const options = values.map((one) => ({ label: one, value: one }));

  if (!parameter.restrictions?.multipleChoices)
    return (
      <div className={className}>
        <SingleSearchBox
          id={id}
          value={chosen[0] ?? ""}
          options={options}
          onChange={onChange}
          disabled={disabled}
          clearTitle={`Wyczyść: ${parameter.name}`}
        />
      </div>
    );

  if (values.length > MAX_CHIPS)
    return (
      <div className={className}>
        <MultipleSearchBox
          id={id}
          value={chosen}
          options={options}
          onChange={onChange}
          disabled={disabled}
        />
      </div>
    );

  return (
    <ToggleGroup
      type="multiple"
      variant="outline"
      value={chosen}
      onValueChange={onChange}
      disabled={disabled}
      aria-label={parameter.name}
      className="flex-wrap justify-start py-1"
    >
      {values.map((one) => (
        <ToggleGroupItem key={one} value={one} className="px-3">
          {one}
        </ToggleGroupItem>
      ))}
    </ToggleGroup>
  );
}

/** What may be typed in a number field, as the old form with its number inputs takes. */
const NUMBERS: Record<string, RegExp> = {
  float: /^\d*([.,]\d*)?$/,
  integer: /^\d*$/,
};

/** A text or a number. A number is kept as text, as the old form keeps it, with a dot. */
function TextValue({
  id,
  parameter,
  value,
  onChange,
  disabled,
  className,
}: ControlProps) {
  const isNumber = parameter.type in NUMBERS;
  const stored = value === undefined ? "" : String(value);

  // What was typed stays on the screen ("3,"), until the value changes from outside.
  const [typed, setTyped] = useState({ stored, text: stored });
  const text = typed.stored === stored ? typed.text : stored;

  return (
    <div className={cn("flex items-center gap-2", className)}>
      <Input
        id={id}
        value={text}
        inputMode={
          parameter.type === "float"
            ? "decimal"
            : parameter.type === "integer"
              ? "numeric"
              : undefined
        }
        autoComplete="off"
        disabled={disabled}
        onChange={(event) => {
          const next = event.target.value;
          if (isNumber && !NUMBERS[parameter.type].test(next)) return;
          // "3," stays on the screen while the person types, and "3" is saved.
          const kept = isNumber
            ? next.replace(",", ".").replace(/\.$/, "")
            : next;
          setTyped({ stored: kept, text: next });
          onChange(kept);
        }}
      />
      {parameter.unit && (
        <span className="text-sm text-muted-foreground">{parameter.unit}</span>
      )}
    </div>
  );
}
