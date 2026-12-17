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
  /** Of the box (list, text field or chips), not of the clear button or unit beside it, so boxes in a column line up. */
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
      <SingleSearchBox
        className={className}
        id={id}
        value={chosen[0] ?? ""}
        options={options}
        onChange={onChange}
        disabled={disabled}
        clearTitle={`Wyczyść: ${parameter.name}`}
      />
    );

  if (values.length > MAX_CHIPS)
    return (
      <Aligned>
        <div className={cn("min-w-0 flex-1", className)}>
          <MultipleSearchBox
            id={id}
            value={chosen}
            options={options}
            onChange={onChange}
            disabled={disabled}
          />
        </div>
      </Aligned>
    );

  return (
    <Aligned>
      <ToggleGroup
        type="multiple"
        variant="outline"
        value={chosen}
        onValueChange={onChange}
        disabled={disabled}
        aria-label={parameter.name}
        className={cn("min-w-0 flex-1 flex-wrap justify-start py-1", className)}
      >
        {values.map((one) => (
          <ToggleGroupItem key={one} value={one} className="px-3">
            {one}
          </ToggleGroupItem>
        ))}
      </ToggleGroup>
    </Aligned>
  );
}

/**
 * The box at the right edge, with the place a list keeps for its clear button after it (a 24 px icon and the gap),
 * so the right edges of all boxes in a column line up. A number's unit takes that place.
 */
function Aligned({
  children,
  after,
}: {
  children: React.ReactNode;
  after?: React.ReactNode;
}) {
  return (
    <div className="flex items-center justify-end gap-2">
      {children}
      <span className="w-6 shrink-0 whitespace-nowrap text-sm text-muted-foreground">
        {after}
      </span>
    </div>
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
    <Aligned after={parameter.unit}>
      <Input
        id={id}
        className={cn("min-w-0 flex-1", className)}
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
    </Aligned>
  );
}
