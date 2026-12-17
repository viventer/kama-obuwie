"use client";

import { ChevronsUpDown } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { itemNounOf } from "@/modules/background-actions/format";
import type {
  ActionItem,
  ActionSummary,
  BackgroundActionsResponse,
} from "@/server/background-actions/types";
import ActionBlock from "./ActionBlock";
import { ActionsToolbar } from "./ActionsToolbar";
import {
  type Filters,
  MIN_SEARCH,
  NO_FILTERS,
  passesOthers,
  STATE_FILTERS,
  type StateFilter,
  titleMatches,
} from "./filters";
import {
  EmptyState,
  LoadingState,
  NoMatchState,
  ReadErrorState,
  StaleBanner,
} from "./PageStates";
import { SECTIONS, type Section, sectionOf } from "./status";
import { useItemSearch } from "./useItemSearch";

/** What the tab reads from the polling hook of the panel (`useBackgroundActions`). The tab does not poll itself. */
export type ActionsSource = {
  data: BackgroundActionsResponse | undefined;
  error: boolean;
  refresh: (options?: { now?: boolean }) => void;
  /** All items of one action (`GET ?id=`): for expanding an action whose items the poll does not carry. */
  loadAction: (id: string) => Promise<ActionItem[]>;
};

type Entry = { id: string; section: Section };
type Layout = { key: string; version: number; entries: Entry[] };

/** Changes of an action that make its loaded items old. */
const signatureOf = (action: ActionSummary) =>
  `${action.state}:${action.progressAt}:${Object.values(action.counts).join(",")}`;

const ENTRIES_EQUAL = (a: Entry[], b: Entry[]) =>
  a.length === b.length &&
  a.every(
    (entry, i) => entry.id === b[i]?.id && entry.section === b[i]?.section,
  );

const EMPTY_MESSAGES: Partial<Record<StateFilter, string>> = {
  failed: "Brak nieudanych akcji",
  running: "Brak trwających akcji",
  succeeded: "Brak udanych akcji",
};

/**
 * The tab "Akcje w tle" (spec §3.3). The order of the list lives here and changes only on three occasions: entering the
 * page, changing a filter and "Ułóż listę". Everything else (counts, states, rows) changes in place (K18).
 */
export default function ActionsScreen({
  data,
  error,
  refresh,
  loadAction,
  focusActionId,
}: ActionsSource & { focusActionId?: string }) {
  const [filters, setFilters] = useState<Filters>(NO_FILTERS);
  const [layout, setLayout] = useState<Layout | null>(null);
  const [expanded, setExpanded] = useState<ReadonlySet<string>>(new Set());
  const [loaded, setLoaded] = useState<
    Record<string, { signature: string; items: ActionItem[] }>
  >({});
  // The last items the poll carried for each action: they stay when the action leaves "failed" and "running" and the
  // poll stops carrying them, so rows do not vanish under the cursor while the full read is on its way (K18).
  const [seen, setSeen] = useState<Record<string, ActionItem[]>>({});
  const [highlighted, setHighlighted] = useState<string | null>(null);
  const loading = useRef(new Set<string>());

  const actions = data?.actions ?? [];
  const labels = data?.labels ?? {};
  const viewerId = data?.viewerId ?? "";
  const search = useItemSearch(
    filters.query,
    // Counters change all the time; what the answer depends on is which actions exist and in which state.
    actions.map((a) => `${a.id}:${a.state}`).join("|"),
  );

  const kindLabel = (action: ActionSummary) =>
    labels[action.type] ?? action.type;
  const passes = (action: ActionSummary, state: StateFilter) =>
    passesOthers(
      action,
      filters,
      viewerId,
      kindLabel(action),
      search.matched?.[action.id],
    ) &&
    (STATE_FILTERS.find((f) => f.id === state)?.test(action) ?? true);

  // The order of the list (newest first) with the section each action is in at this moment.
  const arranged = (): Entry[] =>
    actions
      .filter((action) => passes(action, filters.state))
      .sort((a, b) => b.startedAt - a.startedAt || a.id.localeCompare(b.id))
      .map((action) => ({ id: action.id, section: sectionOf(action) }));

  const layoutKey = [
    filters.state,
    filters.mine,
    filters.kind,
    filters.query.trim(),
    search.answeredFor,
  ].join("|");
  if (data && layout?.key !== layoutKey)
    setLayout({
      key: layoutKey,
      version: (layout?.version ?? 0) + 1,
      entries: arranged(),
    });

  const byId = new Map(actions.map((action) => [action.id, action]));
  const entries = (layout?.entries ?? []).filter((entry) => byId.has(entry.id));
  const changed = Boolean(layout) && !ENTRIES_EQUAL(arranged(), entries);

  const lay = () => {
    // The highlight scrolls to the block and takes the focus: not when the list is laid out from the filter.
    setHighlighted(null);
    setLayout((now) => ({
      key: layoutKey,
      version: (now?.version ?? 0) + 1,
      entries: arranged(),
    }));
    document.getElementById(`actions-filter-${filters.state}`)?.focus();
  };
  const change = (next: Filters) => {
    setHighlighted(null);
    setFilters(next);
  };
  const clear = () => {
    change(NO_FILTERS);
    document.getElementById("actions-filter-all")?.focus();
  };

  // Coming from the indicator or a message: show the action, whatever the filters were.
  const handled = useRef<string | undefined>(undefined);
  useEffect(() => {
    if (!data || !focusActionId || handled.current === focusActionId) return;
    if (!byId.has(focusActionId)) return;
    handled.current = focusActionId;
    setFilters(NO_FILTERS);
    setHighlighted(focusActionId);
  }, [data, focusActionId]);
  useEffect(() => {
    if (!highlighted || filters !== NO_FILTERS) return;
    const block = document.getElementById(`akcja-${highlighted}`);
    if (!block) return;
    document
      .getElementById(`title-${highlighted}`)
      ?.focus({ preventScroll: true });
    block.scrollIntoView({
      block: block.offsetHeight > window.innerHeight * 0.7 ? "start" : "center",
    });
  }, [highlighted, layout?.version]);

  useEffect(() => {
    if (data?.items) setSeen((now) => ({ ...now, ...data.items }));
  }, [data]);

  // Items the poll does not carry: of an expanded action, and of one that was shown and has left "failed" and
  // "running". Read when they are needed and again when the action changes.
  useEffect(() => {
    for (const action of actions) {
      const id = action.id;
      const polled = data?.items?.[id];
      if (polled && polled.length >= action.total) continue;
      if (!expanded.has(id) && (polled || !seen[id])) continue;
      const signature = signatureOf(action);
      if (loaded[id]?.signature === signature || loading.current.has(id))
        continue;
      loading.current.add(id);
      loadAction(id)
        .then((items) =>
          setLoaded((now) => ({ ...now, [id]: { signature, items } })),
        )
        .catch(() => undefined)
        .finally(() => loading.current.delete(id));
    }
  }, [expanded, data, seen, loaded]);

  const itemsOf = (action: ActionSummary): ActionItem[] | undefined => {
    const polled = data?.items?.[action.id];
    if (polled && polled.length >= action.total) return polled;
    return loaded[action.id]?.items ?? seen[action.id] ?? polled;
  };

  const toggle = (id: string, open: boolean) =>
    setExpanded((now) => {
      const next = new Set(now);
      if (open) next.add(id);
      else next.delete(id);
      return next;
    });

  if (!data) {
    return error ? (
      <ReadErrorState onRetry={() => refresh({ now: true })} />
    ) : (
      <LoadingState />
    );
  }

  const counts = Object.fromEntries(
    STATE_FILTERS.map(({ id }) => [
      id,
      actions.filter((action) => passes(action, id)).length,
    ]),
  ) as Record<StateFilter, number>;

  const searching = filters.query.trim().length >= MIN_SEARCH;
  const body = () => {
    if (!actions.length) return <EmptyState />;
    if (!entries.length) {
      const onlyState = !filters.mine && !filters.kind && !filters.query.trim();
      return (
        <NoMatchState
          message={
            (onlyState && EMPTY_MESSAGES[filters.state]) ||
            "Nic nie pasuje do filtrów"
          }
          onClear={clear}
        />
      );
    }
    return SECTIONS.map(({ id, title }) => {
      const these = entries.filter((entry) => entry.section === id);
      if (!these.length) return null;
      return (
        <section
          key={id}
          aria-labelledby={`actions-section-${id}`}
          className="mb-8"
        >
          <h2
            id={`actions-section-${id}`}
            className="mb-2 text-base font-medium"
          >
            {title}
          </h2>
          <ul
            className={`m-0 list-none p-0 ${id === "failed" ? "space-y-3" : "*:not-first:border-t-0"}`}
          >
            {these.map(({ id: actionId }) => {
              const action = byId.get(actionId);
              if (!action) return null;
              const narrowed =
                searching &&
                !titleMatches(action, kindLabel(action), filters.query);
              return (
                <ActionBlock
                  key={actionId}
                  action={action}
                  items={
                    narrowed ? search.matched?.[actionId] : itemsOf(action)
                  }
                  viewerId={viewerId}
                  itemNoun={itemNounOf(data.nouns, action.type)}
                  title={action.title}
                  expanded={expanded.has(actionId)}
                  onExpandedChange={(open) => toggle(actionId, open)}
                  onChanged={refresh}
                  layoutVersion={layout?.version}
                  narrowed={narrowed}
                  highlighted={highlighted === actionId}
                />
              );
            })}
          </ul>
        </section>
      );
    });
  };

  return (
    <div>
      {changed && (
        <div className="mb-3 flex items-center justify-end gap-3">
          <span className="text-sm text-muted-foreground">
            Część akcji zmieniła stan
          </span>
          <Button type="button" size="sm" onClick={lay}>
            <ChevronsUpDown aria-hidden />
            Ułóż listę
          </Button>
        </div>
      )}
      <ActionsToolbar
        filters={filters}
        counts={counts}
        labels={labels}
        onChange={change}
        onClear={clear}
      />
      {error && <StaleBanner onRetry={() => refresh({ now: true })} />}
      {search.failed && (
        <p role="alert" className="mb-4 text-sm text-muted-foreground">
          Nie udało się przeszukać elementów. Wyniki mogą być niepełne.
        </p>
      )}
      {body()}
    </div>
  );
}
