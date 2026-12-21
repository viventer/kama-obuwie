import { TriangleAlert } from "lucide-react";
import Link from "next/link";
import { cn } from "@/lib/utils";
import type { ThreadTab } from "@/modules/customer-service/schemas";
import { TAB_LABELS } from "@/modules/customer-service/templateFields";
import type { ThreadListView } from "@/modules/customer-service/types";
import { clock } from "./format";
import { BAD, FOCUS_RING } from "./styles";

const TABS: ThreadTab[] = ["MESSAGES", "DISPUTES", "CLAIMS"];

/** The title, the three tabs with what waits in each, and when Allegro was last read. */
export default function PageHeader({
  tab,
  list,
  tabHref,
}: {
  tab: ThreadTab;
  list: Pick<ThreadListView, "access" | "counts" | "sync">;
  tabHref: (tab: ThreadTab) => string;
}) {
  const hasAccess = list.access === "OK";
  return (
    <div className="mb-4 flex flex-wrap items-end justify-between gap-x-6 gap-y-2">
      <h1 className="text-2xl font-medium">Obsługa klienta</h1>
      <nav
        aria-label="Rodzaj spraw"
        className="inline-flex rounded-xs bg-foreground/10 p-0.5"
      >
        {TABS.map((key) => {
          const { count, isUrgent } = list.counts[key];
          const isActive = key === tab;
          return (
            <Link
              key={key}
              href={tabHref(key)}
              aria-current={isActive ? "page" : undefined}
              className={cn(
                "inline-flex h-8 items-center gap-2 rounded-xs px-3 text-sm",
                isActive
                  ? "bg-card font-medium shadow-xs"
                  : "hover:bg-foreground/10",
                FOCUS_RING,
              )}
            >
              {TAB_LABELS[key]}
              <span
                className={cn(
                  "inline-flex items-center gap-0.5 rounded-full bg-foreground/15 px-1.5 text-xs",
                  isUrgent && hasAccess && cn("bg-destructive/20", BAD),
                )}
              >
                {isUrgent && hasAccess && (
                  <TriangleAlert aria-hidden className="size-3" />
                )}
                <span
                  aria-hidden={isUrgent && hasAccess ? undefined : undefined}
                >
                  {hasAccess ? count : "–"}
                </span>
                <span className="sr-only">
                  {hasAccess
                    ? ` w toku${isUrgent ? ", w tym pilna" : ""}`
                    : " brak danych"}
                </span>
              </span>
            </Link>
          );
        })}
      </nav>
      <p className="text-right text-xs text-muted-foreground">
        {!hasAccess ? (
          "Nie pobieramy: brak uprawnień"
        ) : list.sync.isStale ? (
          <span className={BAD}>
            Ostatnie pobranie{" "}
            {list.sync.lastSuccessAt ? clock(list.sync.lastSuccessAt) : "—"}
          </span>
        ) : list.sync.lastSuccessAt ? (
          `Pobrano o ${clock(list.sync.lastSuccessAt)}`
        ) : (
          "Jeszcze nie pobrano"
        )}
        <br />
        sprawdzamy co 15 min, 7:00–21:00
      </p>
    </div>
  );
}
