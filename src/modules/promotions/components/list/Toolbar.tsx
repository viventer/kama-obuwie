import { RefreshCw, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";

export type First = "proposed" | "chosen";

/** Above the whole list: the minimum of orders and what comes first. */
export default function Toolbar({
  filter,
  onFilter,
  first,
  onFirst,
  canRearrange,
  onRearrange,
  hiddenChosen,
}: {
  filter: string;
  onFilter: (value: string) => void;
  first: First;
  onFirst: (first: First) => void;
  /** The choice changed since the top of the list was arranged. */
  canRearrange: boolean;
  onRearrange: () => void;
  /** Chosen offers that the filter hides. */
  hiddenChosen: number;
}) {
  return (
    <div className="mb-2 flex min-h-12 flex-wrap items-center gap-x-8 gap-y-2">
      <div className="flex items-center gap-2">
        <Label htmlFor="minimum-orders">Minimum zamówień oferty</Label>
        <Input
          id="minimum-orders"
          type="number"
          min={0}
          inputMode="numeric"
          placeholder="0"
          value={filter}
          onChange={(event) => onFilter(event.target.value)}
          className="w-20"
        />
        {filter && (
          <Button
            type="button"
            variant="ghost"
            size="sm"
            onClick={() => {
              onFilter("");
              document.getElementById("minimum-orders")?.focus();
            }}
          >
            <X aria-hidden="true" />
            Wyczyść
          </Button>
        )}
      </div>
      {/* biome-ignore lint/a11y/useSemanticElements: a fieldset would need a reset; the group only names the toggles */}
      <div
        role="group"
        aria-label="Pokaż najpierw"
        className="flex items-center gap-2"
      >
        <span className="text-sm leading-none font-medium">Pokaż najpierw</span>
        <ToggleGroup
          type="single"
          variant="outline"
          value={first}
          onValueChange={(value) => {
            if (value === "proposed" || value === "chosen") onFirst(value);
          }}
        >
          <ToggleGroupItem value="proposed" className="px-3">
            proponowane
          </ToggleGroupItem>
          <ToggleGroupItem value="chosen" id="first-chosen" className="px-3">
            wybrane
          </ToggleGroupItem>
        </ToggleGroup>
        {canRearrange && (
          <Button type="button" variant="ghost" size="sm" onClick={onRearrange}>
            <RefreshCw aria-hidden="true" />
            Ułóż ponownie
          </Button>
        )}
      </div>
      <span role="status" className="text-sm font-medium">
        {hiddenChosen > 0 && `Filtr ukrywa wybrane oferty: ${hiddenChosen}`}
      </span>
    </div>
  );
}
