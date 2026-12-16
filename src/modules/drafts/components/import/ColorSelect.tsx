"use client";

import { SingleSearchBox } from "@/modules/catalog/components/form/SingleSearchSelect";

/** A value of an Allegro dictionary of colors. There are three of these for every color. */
export default function ColorSelect({
  label,
  value,
  options,
  onChange,
  isOptional = false,
  disabled,
}: {
  label: string;
  value: string;
  options: string[];
  onChange: (value: string) => void;
  /** Then the list can clear the value. */
  isOptional?: boolean;
  disabled: boolean;
}) {
  return (
    <SingleSearchBox
      compact
      clear={isOptional ? "item" : "none"}
      aria-label={`${label}: ${value || "nie wybrano"}`}
      // Also a value that the dictionary does not have any more stays visible.
      placeholder={value || label}
      value={value}
      options={options.map((option) => ({ label: option, value: option }))}
      onChange={onChange}
      disabled={disabled}
    />
  );
}
