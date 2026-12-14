"use client";

import { X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Toggle } from "@/components/ui/toggle";
import {
  type Filters,
  hasFilters,
  STATE_FILTERS,
  type StateFilter,
} from "./filters";

const ALL_KINDS = "all";

/** State filters with counts, "Tylko moje", the kind and the search (spec §3.3). */
export function ActionsToolbar({
  filters,
  counts,
  labels,
  onChange,
  onClear,
}: {
  filters: Filters;
  counts: Record<StateFilter, number>;
  labels: Record<string, string>;
  onChange: (filters: Filters) => void;
  onClear: () => void;
}) {
  return (
    <search
      aria-label="Filtry akcji"
      className="mb-6 flex flex-wrap items-center gap-4"
    >
      <fieldset className="inline-flex h-10 shrink-0 items-center gap-1 rounded-xs bg-card px-1.5 py-1 tabular-nums">
        <legend className="sr-only">Stan akcji</legend>
        {STATE_FILTERS.map(({ id, label }) => (
          <Toggle
            key={id}
            id={`actions-filter-${id}`}
            pressed={filters.state === id}
            // Pressing the active filter again does not turn it off: one of them is always on.
            onPressedChange={() => onChange({ ...filters, state: id })}
            className="h-full rounded-xs px-3 text-text hover:bg-foreground/15 data-[state=on]:bg-primary data-[state=on]:text-primary-foreground"
          >
            {label} {counts[id]}
          </Toggle>
        ))}
      </fieldset>
      <Label className="shrink-0 cursor-pointer">
        <Checkbox
          checked={filters.mine}
          onCheckedChange={(checked) =>
            onChange({ ...filters, mine: checked === true })
          }
        />
        Tylko moje
      </Label>
      <Select
        value={filters.kind || ALL_KINDS}
        onValueChange={(kind) =>
          onChange({ ...filters, kind: kind === ALL_KINDS ? "" : kind })
        }
      >
        <SelectTrigger
          aria-label="Rodzaj akcji"
          className="w-48 shrink-0 text-sm"
        >
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          <SelectItem value={ALL_KINDS}>Rodzaj: wszystkie</SelectItem>
          {Object.entries(labels).map(([type, label]) => (
            <SelectItem key={type} value={type}>
              {label}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
      <Input
        type="search"
        value={filters.query}
        onChange={(event) =>
          onChange({ ...filters, query: event.target.value })
        }
        aria-label="Szukaj zamówienia, oferty lub modelu"
        placeholder="Zamówienie, oferta lub model"
        className="max-w-none min-w-32 flex-1 text-sm md:text-sm"
      />
      {hasFilters(filters) && (
        <Button type="button" size="sm" variant="ghost" onClick={onClear}>
          <X aria-hidden />
          Wyczyść filtry
        </Button>
      )}
    </search>
  );
}
