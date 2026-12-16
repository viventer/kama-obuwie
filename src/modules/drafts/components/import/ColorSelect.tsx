"use client";

import { Check, ChevronsUpDown } from "lucide-react";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import {
  Command,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
} from "@/components/ui/command";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover";

/**
 * A searchable list for a value of an Allegro dictionary. `SingleSearchSelect` of the catalog works only inside a form
 * of react-hook-form, and there are three of these for every color.
 */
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
  const [open, setOpen] = useState(false);
  const pick = (next: string) => {
    onChange(next);
    setOpen(false);
  };

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <Button
          variant="outline"
          role="combobox"
          aria-expanded={open}
          aria-label={`${label}: ${value || "nie wybrano"}`}
          disabled={disabled}
          className="h-8 w-full justify-between bg-card px-2 font-normal"
        >
          <span className={value ? "truncate" : "truncate opacity-60"}>
            {value || label}
          </span>
          <ChevronsUpDown aria-hidden className="size-4 opacity-50" />
        </Button>
      </PopoverTrigger>
      <PopoverContent align="end" className="w-56 p-0">
        <Command>
          <CommandInput placeholder="Szukaj" />
          <CommandList>
            <CommandEmpty>Brak wyników.</CommandEmpty>
            <CommandGroup>
              {isOptional && value && (
                <CommandItem value="usuń wybór" onSelect={() => pick("")}>
                  Usuń wybór
                </CommandItem>
              )}
              {options.map((option) => (
                <CommandItem
                  key={option}
                  value={option}
                  onSelect={() => pick(option)}
                >
                  <span className="grow">{option}</span>
                  {option === value && <Check aria-hidden className="size-4" />}
                </CommandItem>
              ))}
            </CommandGroup>
          </CommandList>
        </Command>
      </PopoverContent>
    </Popover>
  );
}
