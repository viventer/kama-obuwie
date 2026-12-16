"use client";

import { Check, ChevronsUpDown } from "lucide-react";
import { type ComponentProps, useState } from "react";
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

export type SearchOption = { value: string; label: string; detail?: string };

/** Every typed word has to be somewhere in the label or the detail, in any order. */
const matchWords = (_value: string, search: string, keywords?: string[]) => {
  const text = (keywords ?? []).join(" ").toLocaleLowerCase("pl");
  const words = search.toLocaleLowerCase("pl").split(/\s+/);
  return words.every((word) => text.includes(word)) ? 1 : 0;
};

/**
 * A list to search and choose from, with its own trigger. Without `react-hook-form`, unlike
 * `catalog/components/form/SingleSearchSelect`.
 */
export default function SearchSelect({
  options,
  value,
  onChange,
  placeholder,
  searchPlaceholder = "Szukaj…",
  emptyText = "Nic nie pasuje.",
  clearable = false,
  footer,
  inDialog = false,
  ...trigger
}: {
  options: SearchOption[];
  value: string | undefined;
  onChange: (value: string | undefined) => void;
  placeholder: string;
  searchPlaceholder?: string;
  emptyText?: string;
  clearable?: boolean;
  footer?: { label: string; onSelect: () => void };
  /** A dialog blocks the pointer outside itself, so the list stays inside it. */
  inDialog?: boolean;
} & Pick<ComponentProps<"button">, "id" | "disabled" | "aria-label">) {
  const [isOpen, setIsOpen] = useState(false);
  const selected = options.find((option) => option.value === value);
  const choose = (next: string | undefined) => {
    setIsOpen(false);
    onChange(next);
  };

  return (
    <Popover open={isOpen} onOpenChange={setIsOpen}>
      <PopoverTrigger asChild>
        <Button
          variant="outline"
          role="combobox"
          aria-expanded={isOpen}
          className="w-full min-w-0 justify-between font-normal"
          {...trigger}
        >
          <span
            className={`truncate ${selected ? "" : "text-muted-foreground"}`}
          >
            {selected?.label ?? placeholder}
          </span>
          <ChevronsUpDown aria-hidden className="opacity-50" />
        </Button>
      </PopoverTrigger>
      <PopoverContent
        align="start"
        disablePortal={inDialog}
        className="w-(--radix-popover-trigger-width) min-w-72 p-0"
      >
        <Command filter={matchWords}>
          <CommandInput placeholder={searchPlaceholder} />
          <CommandList>
            <CommandEmpty>{emptyText}</CommandEmpty>
            <CommandGroup>
              {options.map((option) => (
                <CommandItem
                  key={option.value}
                  value={option.value}
                  keywords={[option.label, option.detail ?? ""]}
                  onSelect={() => choose(option.value)}
                >
                  <span className="min-w-0 flex-1">
                    <span className="block truncate">{option.label}</span>
                    {option.detail && (
                      <span className="block truncate text-xs text-muted-foreground">
                        {option.detail}
                      </span>
                    )}
                  </span>
                  {option.value === value && <Check aria-hidden />}
                </CommandItem>
              ))}
            </CommandGroup>
          </CommandList>
          {(footer || (clearable && selected)) && (
            <div className="flex flex-col items-start gap-1 border-t p-1">
              {clearable && selected && (
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={() => choose(undefined)}
                >
                  Usuń wybór
                </Button>
              )}
              {footer && (
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={() => {
                    setIsOpen(false);
                    footer.onSelect();
                  }}
                >
                  {footer.label}
                </Button>
              )}
            </div>
          )}
        </Command>
      </PopoverContent>
    </Popover>
  );
}
