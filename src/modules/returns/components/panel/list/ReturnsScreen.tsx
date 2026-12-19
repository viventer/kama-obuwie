"use client";

import {
  Check,
  ChevronLeft,
  ChevronRight,
  RefreshCw,
  Undo2,
} from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { Button } from "@/components/admin/ui/button";
import { Input } from "@/components/admin/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/admin/ui/select";
import { Alert } from "@/components/ui/alert";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { useRunAction } from "@/hooks/useRunAction";
import { useToast } from "@/hooks/useToast";
import { cn } from "@/lib/utils";
import { refreshParcelsAction } from "@/modules/returns/actions";
import ReturnsTable, {
  returnCardHref,
} from "@/modules/returns/components/tables/ReturnsTable";
import { RETURN_TABS } from "@/modules/returns/return-tabs";
import type { ReturnsList } from "@/modules/returns/schemas";
import { STORE_RETURN_STATUS_LABELS } from "@/modules/returns/status";
import {
  countByTab,
  type Filters,
  filterRows,
  getActiveTab,
  getPageCount,
  getStatusOptions,
  hasNarrowing,
  hasQuery,
  NO_FILTERS,
  PAGE_SIZE,
  type SourceFilter,
  type StatusFilter,
  type TabFilter,
} from "./filters";
import {
  dayAndClockLabel,
  getRefreshMessage,
  returnsCountLabel,
  SOURCE_LABELS,
} from "./labels";

const TABS: { tab: TabFilter; label: string }[] = [
  ...RETURN_TABS,
  { tab: "ALL", label: "Wszystkie" },
];

/** Everything above the table plus the table: tabs, "Odśwież statusy", the search and the filters. */
export default function ReturnsScreen({
  rows,
  allegroFailed,
  refreshedAt,
  now,
}: ReturnsList & { now: number }) {
  const router = useRouter();
  const { showToast } = useToast();
  const run = useRunAction({
    noResponse:
      "Brak odpowiedzi serwera. Odśwież stronę i sprawdź, czy statusy się zmieniły.",
  });
  const [filters, setFilters] = useState<Filters>(NO_FILTERS);
  const [pageIndex, setPageIndex] = useState(0);
  const [refreshing, setRefreshing] = useState(false);
  const [retrying, startRetry] = useTransition();

  const activeTab = getActiveTab(filters);
  const found = filterRows(rows, filters);
  const pageCount = getPageCount(found.length);
  // Rows can disappear under the page (a refresh, a finished return): the last page that exists is shown.
  const page = Math.min(pageIndex, pageCount - 1);
  const shown = found.slice(page * PAGE_SIZE, (page + 1) * PAGE_SIZE);
  const counts = countByTab(rows);
  const statuses = getStatusOptions(activeTab, rows);

  // A new phrase, tab, source or status starts from the first page.
  const change = (next: Partial<Filters>) => {
    setFilters((current) => ({ ...current, ...next }));
    setPageIndex(0);
  };
  const clear = () => change({ source: "ALL", status: "ALL", query: "" });

  const refreshStatuses = async () => {
    setRefreshing(true);
    const result = await run(refreshParcelsAction({}));
    setRefreshing(false);
    if (result) showToast(getRefreshMessage(result.data), "success");
  };

  return (
    <div className="flex max-w-[1440px] flex-col gap-3">
      {allegroFailed && (
        <Alert variant="destructive" role="alert">
          <p>
            <b>Nie udało się pobrać zwrotów z Allegro.</b> Widzisz tylko zwroty
            ze sklepu.{" "}
            <button
              type="button"
              className="underline"
              disabled={retrying}
              onClick={() => startRetry(() => router.refresh())}
            >
              Spróbuj ponownie
            </button>{" "}
            albo{" "}
            <Link href="/admin-auth/allegro-connect" className="underline">
              połącz konto Allegro
            </Link>
            .
          </p>
        </Alert>
      )}
      <Tabs
        value={activeTab}
        // A tab ends a search: the phrase would keep showing every tab.
        onValueChange={(tab) =>
          change({ tab: tab as TabFilter, status: "ALL", query: "" })
        }
        className="gap-3"
      >
        <div className="flex flex-wrap items-center justify-between gap-4">
          <TabsList>
            {TABS.map(({ tab, label }) => (
              <TabsTrigger key={tab} value={tab}>
                {label}{" "}
                <span className="font-normal opacity-75 tabular-nums">
                  {counts[tab]}
                </span>
              </TabsTrigger>
            ))}
          </TabsList>
          <div className="flex items-center gap-4">
            <span role="status" className="text-sm text-muted-foreground">
              {refreshing
                ? "Sprawdzamy paczki w InPost"
                : `Statusy paczek: ${refreshedAt ? dayAndClockLabel(refreshedAt, now) : "jeszcze nie sprawdzano"}`}
            </span>
            <Button
              type="button"
              disabled={refreshing}
              onClick={refreshStatuses}
            >
              <RefreshCw
                aria-hidden
                className={cn(
                  refreshing && "animate-spin motion-reduce:animate-none",
                )}
              />
              {refreshing ? "Odświeżamy…" : "Odśwież statusy"}
            </Button>
          </div>
        </div>
        <search
          aria-label="Filtry zwrotów"
          className="flex flex-wrap items-center gap-3"
        >
          <Input
            type="search"
            value={filters.query}
            // A phrase searches every tab, so a status of the old tab would hide rows for no visible reason.
            onChange={(event) =>
              change({ query: event.target.value, status: "ALL" })
            }
            onKeyDown={(event) => {
              // A scanned code leaves one return: Enter opens it.
              if (
                event.key === "Enter" &&
                hasQuery(filters) &&
                found.length === 1 &&
                found[0].source === "SHOP"
              ) {
                router.push(returnCardHref(found[0].id), { scroll: false });
              }
            }}
            aria-label="Szukaj zwrotów"
            placeholder="Kod z paczki, zamówienie, nazwisko"
            className="w-80 max-w-full"
          />
          <Select
            value={filters.source}
            onValueChange={(source) =>
              change({ source: source as SourceFilter })
            }
          >
            <SelectTrigger aria-label="Źródło zwrotu" className="w-50">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="ALL">Wszystkie źródła</SelectItem>
              <SelectItem value="SHOP">{SOURCE_LABELS.SHOP}</SelectItem>
              <SelectItem value="ALLEGRO">{SOURCE_LABELS.ALLEGRO}</SelectItem>
            </SelectContent>
          </Select>
          <Select
            value={filters.status}
            onValueChange={(status) =>
              change({ status: status as StatusFilter })
            }
          >
            <SelectTrigger aria-label="Status zwrotu" className="w-50">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="ALL">Wszystkie statusy</SelectItem>
              {statuses.map((status) => (
                <SelectItem key={status} value={status}>
                  {STORE_RETURN_STATUS_LABELS[status]}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </search>
        <TabsContent value={activeTab}>
          {rows.length === 0 ? (
            <Empty>
              <Undo2 className="size-10 text-muted-foreground" aria-hidden />
              <b>Nie ma jeszcze żadnych zwrotów</b>
              <span className="text-muted-foreground">
                Zgłoszenia ze sklepu i z Allegro pojawią się tutaj same.
              </span>
            </Empty>
          ) : found.length === 0 ? (
            <NoRows
              narrowed={hasNarrowing(filters)}
              query={filters.query}
              tab={activeTab}
              onClear={clear}
            />
          ) : (
            <>
              <ReturnsTable rows={shown} now={now} />
              <div className="flex items-center justify-between gap-4 py-4 text-sm text-muted-foreground">
                <span>
                  {returnsCountLabel(found.length, rows.length)}
                  {activeTab === "TODO" &&
                    !hasQuery(filters) &&
                    ", najstarsze na górze"}
                  . Allegro: ostatnie 30 dni.
                </span>
                <span className="flex items-center gap-2">
                  {pageCount > 1 && (
                    <span className="tabular-nums">
                      Strona {page + 1} z {pageCount}
                    </span>
                  )}
                  <Button
                    type="button"
                    variant="outline"
                    size="icon-sm"
                    aria-label="Poprzednia strona"
                    disabled={page === 0}
                    onClick={() => setPageIndex(page - 1)}
                  >
                    <ChevronLeft aria-hidden />
                  </Button>
                  <Button
                    type="button"
                    variant="outline"
                    size="icon-sm"
                    aria-label="Następna strona"
                    disabled={page >= pageCount - 1}
                    onClick={() => setPageIndex(page + 1)}
                  >
                    <ChevronRight aria-hidden />
                  </Button>
                </span>
              </div>
            </>
          )}
        </TabsContent>
      </Tabs>
    </div>
  );
}

function Empty({ children }: { children: React.ReactNode }) {
  return (
    <div className="flex flex-col items-center gap-3 rounded-xs border px-4 py-16 text-center">
      {children}
    </div>
  );
}

function NoRows({
  narrowed,
  query,
  tab,
  onClear,
}: {
  narrowed: boolean;
  query: string;
  tab: TabFilter;
  onClear: () => void;
}) {
  if (!narrowed) {
    return (
      <Empty>
        {tab === "TODO" && (
          <Check className="size-10 text-success" aria-hidden />
        )}
        <b>{tab === "TODO" ? "Wszystko zrobione" : "Nic tu nie ma"}</b>
      </Empty>
    );
  }
  return (
    <Empty>
      <b>Brak zwrotów dla tego wyszukiwania</b>
      <span className="text-muted-foreground">
        {query.trim()
          ? `Szukamy „${query.trim()}” we wszystkich zakładkach.`
          : "Żaden zwrot nie pasuje do wybranych filtrów."}
      </span>
      <Button type="button" onClick={onClear}>
        Wyczyść filtry
      </Button>
    </Empty>
  );
}
