import { RefreshCw } from "lucide-react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { costLabel, offersLabel } from "./format";

/** The sticky bar: where the page is, the date of the data, the refresh and the cost of what is chosen. */
export default function PageBar({
  list,
  firstLabel,
  status,
  stale,
  refreshing,
  selectedCount,
  onRefresh,
  onConfirm,
}: {
  /** The list is shown: the jump links, the sum and the button that starts the highlights. */
  list: boolean;
  /** What the top of the list is called: "Propozycje" or "Wybrane". */
  firstLabel: string;
  /** "Dane z 11.12.2026, 09:42", "Brak danych", "Pobieranie danych z Allegro…". */
  status: string;
  stale: boolean;
  refreshing: boolean;
  selectedCount: number;
  onRefresh: () => void;
  onConfirm: () => void;
}) {
  return (
    <header className="sticky top-0 z-20 flex h-[var(--bar-h)] items-center gap-3 whitespace-nowrap bg-background">
      <h1 className="text-xl font-medium">Wyróżnienia</h1>
      {list && (
        <nav aria-label="Części strony" className="flex items-center gap-1">
          <Button
            type="button"
            variant="ghost"
            size="sm"
            onClick={() => window.scrollTo({ top: 0 })}
          >
            {firstLabel}
          </Button>
          <Button
            type="button"
            variant="ghost"
            size="sm"
            onClick={() =>
              document.getElementById("pozostale")?.scrollIntoView()
            }
          >
            Pozostałe oferty
          </Button>
        </nav>
      )}
      <span className="grow" />
      <span
        role="status"
        className={cn(
          "text-sm",
          stale ? "font-medium" : "text-muted-foreground",
        )}
      >
        {status}
      </span>
      <Button type="button" size="sm" onClick={onRefresh} disabled={refreshing}>
        <RefreshCw
          aria-hidden="true"
          className={cn(
            refreshing && "animate-spin motion-reduce:animate-none",
          )}
        />
        Odśwież
      </Button>
      {list && (
        <>
          <span role="status" className="ml-2 text-lg tabular-nums">
            <b className="font-bold">{offersLabel(selectedCount)}</b>,{" "}
            <b className="font-bold">{costLabel(selectedCount)}</b>
          </span>
          <Button
            type="button"
            variant="important"
            disabled={selectedCount === 0}
            onClick={onConfirm}
          >
            Włącz wyróżnienia
          </Button>
        </>
      )}
    </header>
  );
}
