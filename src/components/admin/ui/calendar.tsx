"use client";

import { ChevronLeftIcon, ChevronRightIcon } from "lucide-react";
import * as React from "react";
import {
  type DayButton,
  DayPicker,
  getDefaultClassNames,
} from "react-day-picker";
import { pl } from "react-day-picker/locale";
import { buttonVariants } from "@/components/admin/ui/button";
import { cn } from "@/lib/utils";

// shadcn Calendar (react-day-picker) with the panel's sizes: 32 px cells like buttons and fields, 14 px text, the card's
// colour behind it, Polish names, the week from Monday.
function Calendar({
  className,
  classNames,
  ...props
}: React.ComponentProps<typeof DayPicker>) {
  const defaults = getDefaultClassNames();

  return (
    <DayPicker
      locale={pl}
      weekStartsOn={1}
      showOutsideDays={false}
      className={cn("group/calendar w-fit bg-transparent p-2", className)}
      style={{ "--cell-size": "2rem" } as React.CSSProperties}
      classNames={{
        root: cn("w-fit", defaults.root),
        months: cn("relative flex flex-col gap-4", defaults.months),
        month: cn("flex w-full flex-col gap-2", defaults.month),
        nav: cn(
          "absolute inset-x-0 top-0 flex w-full items-center justify-between",
          defaults.nav,
        ),
        button_previous: cn(
          buttonVariants({ variant: "ghost", size: "icon-sm" }),
          "p-0 select-none aria-disabled:opacity-50",
          defaults.button_previous,
        ),
        button_next: cn(
          buttonVariants({ variant: "ghost", size: "icon-sm" }),
          "p-0 select-none aria-disabled:opacity-50",
          defaults.button_next,
        ),
        month_caption: cn(
          "flex h-(--cell-size) w-full items-center justify-center px-(--cell-size) text-sm font-medium capitalize",
          defaults.month_caption,
        ),
        caption_label: cn("select-none", defaults.caption_label),
        month_grid: cn("w-full border-collapse", defaults.month_grid),
        weekdays: cn("flex", defaults.weekdays),
        weekday: cn(
          "flex-1 text-xs font-normal text-muted-foreground select-none",
          defaults.weekday,
        ),
        week: cn("mt-1 flex w-full", defaults.week),
        day: cn(
          "group/day relative h-(--cell-size) w-full p-0 text-center select-none",
          defaults.day,
        ),
        today: cn("rounded-xs border border-border", defaults.today),
        disabled: cn("text-muted-foreground opacity-45", defaults.disabled),
        hidden: cn("invisible", defaults.hidden),
        ...classNames,
      }}
      components={{
        Chevron: CalendarChevron,
        DayButton: CalendarDayButton,
      }}
      {...props}
    />
  );
}

function CalendarChevron({
  orientation,
  className,
}: {
  orientation?: "left" | "right" | "up" | "down";
  className?: string;
}) {
  return orientation === "left" ? (
    <ChevronLeftIcon className={cn("size-4", className)} />
  ) : (
    <ChevronRightIcon className={cn("size-4", className)} />
  );
}

function CalendarDayButton({
  className,
  day,
  modifiers,
  ...props
}: React.ComponentProps<typeof DayButton>) {
  const ref = React.useRef<HTMLButtonElement>(null);
  React.useEffect(() => {
    if (modifiers.focused) ref.current?.focus();
  }, [modifiers.focused]);

  return (
    <button
      ref={ref}
      type="button"
      data-day={day.isoDate}
      data-selected={modifiers.selected || undefined}
      className={cn(
        buttonVariants({ variant: "ghost", size: "icon-sm" }),
        "size-full min-w-(--cell-size) font-normal tabular-nums data-[selected=true]:bg-primary data-[selected=true]:text-primary-foreground data-[selected=true]:hover:bg-primary/75",
        className,
      )}
      {...props}
    />
  );
}

export { Calendar };
