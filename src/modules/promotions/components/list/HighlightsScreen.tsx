"use client";

import { useRouter } from "next/navigation";
import {
  type CSSProperties,
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  useTransition,
} from "react";
import { Switch } from "@/components/ui/switch";
import { useRunAction } from "@/hooks/useRunAction";
import { refreshPromotionsAction } from "@/modules/promotions/actions";
import ConfirmHighlightsDialog from "@/modules/promotions/components/action/ConfirmHighlightsDialog";
import HighlightStatus from "@/modules/promotions/components/action/HighlightStatus";
import { useHighlightActions } from "@/modules/promotions/components/action/use-highlight-actions";
import { useSelection } from "@/modules/promotions/components/use-selection";
import type { PromotionView } from "@/modules/promotions/schemas";
import type { ItemState } from "@/server/background-actions/types";
import { rowId, scoreButtonId } from "./ColourRow";
import { type Group, GroupedTable, type RowContext } from "./ColourTable";
import { momentLabel } from "./format";
import {
  buildModels,
  DEFAULT_SORT,
  filterRemaining,
  meetsMinimum,
  type Sort,
  type SortField,
  sortModels,
  visibleRemaining,
} from "./model";
import Notices, {
  EmptyState,
  FailedFirstState,
  LoadingState,
  NoDataState,
} from "./Notices";
import PageBar from "./PageBar";
import RemainingOffers from "./RemainingOffers";
import { sizeColumnWidth } from "./SizeGrid";
import Toolbar, { type First } from "./Toolbar";

/** While a refresh runs the page reads itself again, never more often than this. */
const REREAD_MS = 10_000;

/** Reads the page again every `REREAD_MS` while `active`, only when the tab is visible. */
function useReread(active: boolean) {
  const router = useRouter();
  useEffect(() => {
    if (!active) return;
    let timer: ReturnType<typeof setTimeout> | undefined;
    let waiting = false;
    const reread = () => {
      if (document.visibilityState !== "visible") {
        waiting = true;
        return;
      }
      waiting = false;
      router.refresh();
      timer = setTimeout(reread, REREAD_MS);
    };
    const onVisible = () => {
      if (waiting && document.visibilityState === "visible") reread();
    };
    timer = setTimeout(reread, REREAD_MS);
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      clearTimeout(timer);
      document.removeEventListener("visibilitychange", onVisible);
    };
  }, [active, router]);
}

const unique = <T,>(items: T[]): T[] => [...new Set(items)];

/** The whole page. It holds the selection and passes it between the list and the confirmation. */
export default function HighlightsScreen({
  view,
  activeOfferIds,
}: {
  view: PromotionView;
  /** Offers busy in background actions when the page was read. */
  activeOfferIds: string[];
}) {
  const { offerStates, markStarted } = useHighlightActions(activeOfferIds);
  const { selected, choices, remove, ...handlers } = useSelection(
    view,
    offerStates,
  );
  const [confirming, setConfirming] = useState(false);
  const [showUnmet, setShowUnmet] = useState(false);
  const [filter, setFilter] = useState("");
  const [first, setFirst] = useState<First>("proposed");
  /** The colours at the top while it starts with the chosen ones: they do not move until "Ułóż ponownie". */
  const [pinned, setPinned] = useState<string[]>([]);
  const [sort, setSort] = useState<Sort>(DEFAULT_SORT);
  const [expandedId, setExpandedId] = useState<string | null>(null);
  const [starting, startRefresh] = useTransition();
  const run = useRunAction();

  const refreshing = view.refresh.status === "running";
  useReread(refreshing);

  // A transition: it stays pending until the page shows the state that the action set, so the old date never flashes.
  const refresh = () =>
    startRefresh(async () => {
      await run(refreshPromotionsAction());
    });

  // ---------- Data of the page, computed once per set of data ----------

  const models = useMemo(
    () => buildModels(view.colours, view.date),
    [view.colours, view.date],
  );
  const modelById = useMemo(
    () => new Map(models.map((model) => [model.colour.id, model])),
    [models],
  );
  const sizeWidth = useMemo(() => sizeColumnWidth(models), [models]);
  const colourOfOffer = useMemo(() => {
    const map = new Map<string, string>();
    for (const { colour } of models) {
      for (const { offerId } of colour.sizes) {
        if (offerId !== null) map.set(offerId, colour.id);
      }
    }
    return map;
  }, [models]);
  const statesByColour = useMemo(() => {
    const map = new Map<string, Map<string, ItemState>>();
    for (const [offerId, state] of offerStates) {
      const colourId = colourOfOffer.get(offerId);
      if (colourId === undefined) continue;
      const states = map.get(colourId) ?? new Map();
      states.set(offerId, state);
      map.set(colourId, states);
    }
    return map;
  }, [offerStates, colourOfOffer]);
  const coloursOf = useCallback(
    (offerIds: string[]) =>
      unique(offerIds.flatMap((id) => colourOfOffer.get(id) ?? [])),
    [colourOfOffer],
  );
  const proposals = useMemo(
    () => ({
      fresh: coloursOf(view.proposals.fresh),
      proven: coloursOf(view.proposals.proven),
    }),
    [view.proposals, coloursOf],
  );
  const proposedIds = useMemo(
    () => new Set([...proposals.fresh, ...proposals.proven]),
    [proposals],
  );
  const proposedSizes = useMemo(() => {
    const sizeOf = new Map<string, string>();
    for (const { colour } of models) {
      for (const { offerId, size } of colour.sizes) {
        if (offerId !== null) sizeOf.set(offerId, size);
      }
    }
    const sizes = new Map<string, string>();
    for (const offerId of [...view.proposals.fresh, ...view.proposals.proven]) {
      const colourId = colourOfOffer.get(offerId);
      const size = sizeOf.get(offerId);
      if (
        colourId !== undefined &&
        size !== undefined &&
        !sizes.has(colourId)
      ) {
        sizes.set(colourId, size);
      }
    }
    return sizes;
  }, [models, colourOfOffer, view.proposals]);

  // ---------- Filter, order and groups ----------

  const minimum = Math.max(0, Number.parseInt(filter, 10) || 0);
  const chosenColours = useMemo(
    () => unique(selected.map(({ colour }) => colour.id)),
    [selected],
  );
  const hiddenChosen = selected.filter(
    ({ colour }) => !meetsMinimum(modelById.get(colour.id)!, minimum),
  ).length;
  const canRearrange =
    first === "chosen" &&
    (chosenColours.length !== pinned.length ||
      chosenColours.some((id) => !pinned.includes(id)));

  const topIds = useMemo(
    () => new Set(first === "chosen" ? pinned : proposedIds),
    [first, pinned, proposedIds],
  );
  const toModels = (ids: string[]) =>
    ids.flatMap((id) => {
      const model = modelById.get(id);
      return model ? [model] : [];
    });
  const topGroups: Group[] =
    first === "chosen"
      ? [{ key: "chosen", title: "Wybrane", models: toModels(pinned) }]
      : [
          { key: "fresh", title: "Nowe", models: toModels(proposals.fresh) },
          {
            key: "proven",
            title: "Sprawdzone",
            models: toModels(proposals.proven),
          },
        ];
  const visibleTop = topGroups
    .map((group) => ({
      ...group,
      models: group.models.filter((model) => meetsMinimum(model, minimum)),
    }))
    .filter((group) => group.models.length > 0);

  const sortedRemaining = useMemo(() => {
    const rest = filterRemaining(
      models.filter((model) => !topIds.has(model.colour.id)),
      minimum,
      offerStates,
      showUnmet,
    );
    return sortModels(rest, sort, minimum, (id) => statesByColour.get(id));
  }, [models, topIds, minimum, sort, statesByColour, offerStates, showUnmet]);
  const remaining = visibleRemaining(sortedRemaining, new Set(chosenColours));

  const anchor = useRef<{ id: string; top: number; focus: boolean } | null>(
    null,
  );
  const toggleScore = useCallback((colourId: string, collapse: boolean) => {
    const row = document.getElementById(rowId(colourId));
    anchor.current = {
      id: colourId,
      top: row?.getBoundingClientRect().top ?? 0,
      focus: collapse,
    };
    setExpandedId((open) => (collapse || open === colourId ? null : colourId));
  }, []);
  // Opening or closing the points must not move the row under the cursor.
  useLayoutEffect(() => {
    const kept = anchor.current;
    if (!kept) return;
    anchor.current = null;
    const row = document.getElementById(rowId(kept.id));
    if (row) {
      // `html` has smooth scrolling, which would show the jump this corrects.
      window.scrollBy({
        top: row.getBoundingClientRect().top - kept.top,
        behavior: "instant",
      });
    }
    if (kept.focus) {
      document
        .getElementById(scoreButtonId(kept.id))
        ?.focus({ preventScroll: true });
    }
  }, [expandedId]);

  const rowHandlers = useMemo(
    () => ({ ...handlers, toggleScore }),
    [
      handlers.toggleColour,
      handlers.clickSize,
      handlers.setMultiple,
      toggleScore,
    ],
  );
  const context: RowContext = {
    choices,
    statesByColour,
    minimum,
    sortField: sort.field,
    proposedSizes,
    markProposed: first === "chosen",
    expandedId,
    date: view.date,
    sizeWidth,
    handlers: rowHandlers,
  };

  const sortBy = useCallback(
    (field: SortField) =>
      setSort((current) => ({
        field,
        ascending: current.field === field && !current.ascending,
      })),
    [],
  );

  // ---------- States of the page ----------

  const { data } = view;
  const noData = data === null;
  const status =
    refreshing || starting
      ? noData
        ? "Pobieranie danych z Allegro…"
        : "Odświeżanie danych z Allegro…"
      : data
        ? `Dane z ${momentLabel(data.fetchedAt)}`
        : "Brak danych";

  const topEmpty =
    first === "chosen"
      ? pinned.length === 0
        ? {
            title: "Nic nie jest wybrane",
            text: "Zaznacz oferty na liście niżej.",
          }
        : {
            title: "Żadna wybrana oferta nie ma tylu zamówień",
            text: "Zmniejsz minimum albo wyczyść filtr.",
          }
      : proposedIds.size === 0
        ? {
            title: "Brak propozycji",
            text: "Oferty możesz wybrać z listy niżej.",
          }
        : {
            title: "Żadna propozycja nie ma tylu zamówień",
            text: "Zmniejsz minimum albo wyczyść filtr.",
          };

  let content: React.ReactNode;
  if (noData) {
    content =
      view.refresh.status === "running" || starting ? (
        <LoadingState />
      ) : view.refresh.status === "failed" ? (
        <FailedFirstState reason={view.refresh.reason} onRetry={refresh} />
      ) : (
        <NoDataState onRefresh={refresh} />
      );
  } else {
    content = (
      <>
        <Notices view={view} />
        <Toolbar
          filter={filter}
          onFilter={setFilter}
          first={first}
          onFirst={(next) => {
            setFirst(next);
            if (next === "chosen") setPinned(chosenColours);
          }}
          canRearrange={canRearrange}
          onRearrange={() => {
            setPinned(chosenColours);
            document
              .getElementById("first-chosen")
              ?.focus({ preventScroll: true });
          }}
          hiddenChosen={hiddenChosen}
        />
        {visibleTop.length > 0 ? (
          <GroupedTable
            label={first === "chosen" ? "Wybrane" : "Propozycje"}
            groups={visibleTop}
            context={context}
          />
        ) : (
          <EmptyState title={topEmpty.title} description={topEmpty.text} />
        )}
        <div id="pozostale" className="mt-14 scroll-mt-[var(--bar-h)] pb-2">
          <div className="flex flex-wrap items-center gap-x-6 gap-y-2">
            <h2 className="text-lg font-medium">Pozostałe oferty</h2>
            <label
              htmlFor="show-unmet"
              className="inline-flex cursor-pointer items-center gap-2 text-sm"
            >
              <Switch
                id="show-unmet"
                checked={showUnmet}
                onCheckedChange={setShowUnmet}
              />
              Pokaż oferty niespełniające warunków
            </label>
          </div>
          {first === "proposed" && proposedIds.size > 0 && (
            <p className="text-sm text-muted-foreground">
              Kolory bez propozycji. Inne rozmiary proponowanych kolorów są
              wyżej, w ich wierszach.
            </p>
          )}
        </div>
        {remaining.length > 0 ? (
          <RemainingOffers
            resetKey={`${sort.field}-${sort.ascending}-${minimum}-${first}-${showUnmet}`}
            models={remaining}
            sort={sort}
            onSort={sortBy}
            context={context}
          />
        ) : sortedRemaining.length > 0 ? (
          <EmptyState
            title="Brak ofert spełniających warunki"
            description="Włącz „Pokaż oferty niespełniające warunków”, aby zobaczyć pozostałe oferty."
          />
        ) : minimum > 0 ? (
          <EmptyState
            title="Brak ofert z taką liczbą zamówień"
            description="Zmniejsz minimum albo wyczyść filtr."
          />
        ) : (
          <EmptyState
            title="Brak innych ofert"
            description="Wszystkie oferty są wyżej."
          />
        )}
      </>
    );
  }

  return (
    <div
      className="@container"
      style={{ "--bar-h": "3.5rem" } as CSSProperties}
    >
      <PageBar
        list={!noData}
        firstLabel={first === "chosen" ? "Wybrane" : "Propozycje"}
        status={status}
        stale={!!data && data.ageDays >= 1}
        refreshing={refreshing || starting}
        selectedCount={selected.length}
        onRefresh={refresh}
        onConfirm={() => setConfirming(true)}
      />
      <HighlightStatus renewals={view.warnings.renewals} />
      {content}
      <ConfirmHighlightsDialog
        open={confirming}
        onOpenChange={setConfirming}
        selected={selected}
        date={view.date}
        onRemoved={remove}
        onStarted={(offerIds) => {
          markStarted(offerIds);
          remove(offerIds);
          setFirst("proposed");
        }}
      />
    </div>
  );
}
