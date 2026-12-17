import { Check, ChevronsUpDown, XIcon } from "lucide-react";
import { useState } from "react";
import IconButton from "@/components/admin/IconButton";
import { Button } from "@/components/admin/ui/button";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/admin/ui/popover";
import {
  Command,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
} from "@/components/ui/command";
import { FormItem, FormLabel } from "@/components/ui/form";
import { cn } from "@/lib/utils";

type Option = {
  label: string;
  value: string;
  /** A second line under the label. */
  detail?: string;
};

type SingleSearchSelectProps = {
  label: string;
  value: string | undefined;
  options: Option[];
  onChange: (value: string) => void;
  placeholder?: string;
};

export default function SingleSearchSelect({
  label,
  ...props
}: SingleSearchSelectProps) {
  return (
    <FormItem>
      <FormLabel>{label}</FormLabel>
      <SingleSearchBox {...props} />
    </FormItem>
  );
}

/**
 * The control without the label of a react-hook-form field. What is optional here is for the new listing card and the
 * import; without it the control looks and works as in the old forms.
 */
export function SingleSearchBox({
  value,
  options,
  onChange,
  placeholder = "Wybierz",
  id,
  disabled,
  clearTitle,
  clear = "button",
  footer,
  compact = false,
  className,
  "aria-label": ariaLabel,
}: Omit<SingleSearchSelectProps, "label"> & {
  id?: string;
  disabled?: boolean;
  clearTitle?: string;
  /** How the value is taken back: the button beside, the first row of the list, or not at all. */
  clear?: "button" | "item" | "none";
  /** An action under the list, e.g. to add what is missing. */
  footer?: { label: string; onSelect: () => void };
  /**
   * A small control in a tight place: the list leaves the parent (not inside a dialog, which would block it), marks the
   * chosen row and also finds by letters that are not next to each other.
   */
  compact?: boolean;
  /** Of the list's box, not of the clear button beside it, so boxes in a column end at one line. */
  className?: string;
  "aria-label"?: string;
}) {
  const [query, setQuery] = useState("");
  const [open, setOpen] = useState(false);

  // `Command` filters as well, more loosely.
  const filtered = compact
    ? options
    : options.filter((opt) =>
        opt.label.toLowerCase().includes(query.toLowerCase()),
      );

  const selectedLabel = options.find((opt) => opt.value === value)?.label;
  const choose = (next: string) => {
    onChange(next);
    setQuery("");
    setOpen(false);
  };

  return (
    // Right-aligned when `className` narrows the box, so a column of boxes ends at one line.
    <div className="flex items-center justify-end gap-2">
      <div className={cn("flex-1", compact && "min-w-0", className)}>
        <Popover open={open} onOpenChange={setOpen}>
          <PopoverTrigger asChild>
            <Button
              id={id}
              variant="outline"
              role="combobox"
              aria-label={ariaLabel}
              disabled={disabled}
              className={cn(
                "justify-between w-full text-base md:text-sm bg-transparent border-primary focus-visible:border-secondary border hover:bg-primary/15 hover:cursor-pointer font-normal",
                compact && "bg-card px-2",
              )}
            >
              <span
                className={cn(
                  compact && "truncate",
                  compact && !value && "opacity-60",
                )}
              >
                {selectedLabel || placeholder}
              </span>
              <ChevronsUpDown className="ml-2 h-4 w-4 shrink-0 opacity-50" />
            </Button>
          </PopoverTrigger>
          <PopoverContent
            disablePortal={!compact}
            align={compact ? "end" : "center"}
            className={cn(
              "w-[var(--radix-popover-trigger-width)] max-h-60 p-0 overflow-hidden z-[100000]",
              compact && "w-56",
            )}
          >
            <Command className="max-h-60">
              <CommandInput
                placeholder="Szukaj…"
                value={query}
                onValueChange={setQuery}
              />
              <CommandList className="scrollbar overflow-auto">
                {/* `Command` shows it only when it has no row left. */}
                {(compact || filtered.length === 0) && (
                  <CommandEmpty>Brak wyników wyszukiwania.</CommandEmpty>
                )}
                <CommandGroup>
                  {clear === "item" && value && (
                    <CommandItem value="usuń wybór" onSelect={() => choose("")}>
                      Usuń wybór
                    </CommandItem>
                  )}
                  {filtered.map((opt) => (
                    <CommandItem
                      key={opt.value}
                      // Two rows with one text would be one row to `Command`.
                      value={
                        opt.detail ? `${opt.label} ${opt.value}` : undefined
                      }
                      onSelect={() => choose(opt.value)}
                    >
                      {opt.detail ? (
                        <span className="min-w-0 flex-1">
                          <span className="block truncate">{opt.label}</span>
                          <span className="block truncate text-xs text-muted-foreground">
                            {opt.detail}
                          </span>
                        </span>
                      ) : compact ? (
                        <span className="grow">{opt.label}</span>
                      ) : (
                        opt.label
                      )}
                      {compact && opt.value === value && (
                        <Check aria-hidden className="size-4" />
                      )}
                    </CommandItem>
                  ))}
                </CommandGroup>
              </CommandList>
              {footer && (
                <div className="border-t p-1">
                  <Button
                    variant="ghost"
                    onClick={() => {
                      setOpen(false);
                      footer.onSelect();
                    }}
                  >
                    {footer.label}
                  </Button>
                </div>
              )}
            </Command>
          </PopoverContent>
        </Popover>
      </div>
      {clear === "button" && (
        <IconButton
          onClick={() => onChange("")}
          title={clearTitle}
          disabled={disabled}
          className="text-primary flex-shrink-0"
        >
          <XIcon className="size-6" />
        </IconButton>
      )}
    </div>
  );
}
