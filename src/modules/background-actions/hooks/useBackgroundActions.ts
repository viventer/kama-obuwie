"use client";

/**
 * The one read of background actions for the whole panel (spec §5.4): the indicator, the menu, the end-of-action
 * messages and the tab take their data from one poll of `GET /api/background-actions`. A route and not a server action,
 * the documented exception in docs/architecture.md: the browser runs server actions one at a time.
 *
 * `BackgroundActionsProvider` (components/indicator) runs the poll in the layout of the panel.
 */
import { usePathname } from "next/navigation";
import {
  createContext,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import {
  IDLE_AFTER_MS,
  MIN_FETCH_GAP_MS,
  pollInterval,
} from "@/modules/background-actions/components/indicator/logic";
import type { IndicatorView } from "@/modules/customer-service/types";
import type {
  ActionItem,
  ActionSummary,
  BackgroundActionsResponse,
} from "@/server/background-actions/types";

const ENDPOINT = "/api/background-actions";

/**
 * What the route answers: the state of actions and, for the panel, the tile of customer service (F10) in the same
 * poll. Null: the read failed on the server, and the tile says so. The engine's own type does not know the field.
 */
export type PanelResponse = BackgroundActionsResponse & {
  customerService?: IndicatorView | null;
};
const MOUSE_THROTTLE_MS = 1_000;

export type BackgroundActionsState = {
  /** The last read. Stays while the next one fails; `undefined` until the first read. */
  data: PanelResponse | undefined;
  /** The tile "Obsługa klienta" from the last read. Null: the server could not read it. `undefined`: not read yet. */
  customerService: IndicatorView | null | undefined;
  /** The last read failed: "Nie udało się odczytać stanu akcji." */
  error: boolean;
  /**
   * Reads now (an action was started). At most once per 15 s, also after a failed read: a read that came too early is
   * made when the 15 s have passed. `{ now: true }` skips the gap: "Spróbuj ponownie" is a deliberate click.
   */
  refresh(options?: { now?: boolean }): void;
  /** All items of one action (`?id=`), for the rows that are expanded. Throws when the read fails. */
  loadAction(actionId: string): Promise<ActionItem[]>;
  /** Whether the open page of an action already shows the result of this one, so it gets no end-of-action message. */
  pageShows(action: ActionSummary): boolean;
};

export const BackgroundActionsContext =
  createContext<BackgroundActionsState | null>(null);

export function useBackgroundActions(): BackgroundActionsState {
  const state = useContext(BackgroundActionsContext);
  if (!state) {
    throw new Error(
      "useBackgroundActions needs BackgroundActionsProvider above it",
    );
  }
  return state;
}

type PageRegistration = { shows: (action: ActionSummary) => boolean };

/**
 * Registrations of pages that show the state of actions themselves: the tab and, later, the card of a model. While one
 * is open the read is every 5 s (when something runs), includes the items (`?items=1`) and such a page gets no
 * end-of-action message for the actions it shows.
 */
export const PageRegistryContext = createContext<{
  register(registration: PageRegistration): () => void;
} | null>(null);

/**
 * Call it in the tab (without options: it shows every action) or in a page of one kind of actions, with `shows`
 * telling which actions that page shows.
 */
export function useActionsPageOpen(options?: {
  shows?: (action: ActionSummary) => boolean;
}): void {
  const registry = useContext(PageRegistryContext);
  const shows = useRef(options?.shows);
  shows.current = options?.shows;
  useEffect(
    () =>
      registry?.register({
        shows: (action) => shows.current?.(action) ?? true,
      }),
    [registry],
  );
}

/** The poll. One instance per panel, in `BackgroundActionsProvider`. */
export function useBackgroundActionsPoll() {
  const [data, setData] = useState<PanelResponse>();
  const [error, setError] = useState(false);
  const pathname = usePathname();

  const pages = useRef(new Set<PageRegistration>());
  const latest = useRef<PanelResponse>(undefined);
  // The poll lives in one effect; these hold what it exposes to the rest of the hook.
  const request = useRef<(now?: boolean) => void>(() => {});
  const navigated = useRef<() => void>(() => {});

  useEffect(() => {
    let lastFetchAt = 0;
    let lastBody = "";
    let hadItems = false;
    let inFlight = false;
    // The read in flight did not ask for the items, and a page that needs them opened meanwhile: read again after it.
    let flightLacksItems = false;
    let readAgain = false;
    let idle = false;
    let lastActivity = Date.now();
    let timer: ReturnType<typeof setTimeout> | undefined;
    let trailing: ReturnType<typeof setTimeout> | undefined;
    let aborter: AbortController | undefined;
    let stopped = false;

    const visible = () => document.visibilityState === "visible";
    const wantsItems = () => pages.current.size > 0;

    async function load() {
      // A hidden tab never asks the server (K14).
      if (stopped || !visible()) return;
      if (inFlight) {
        if (wantsItems() && flightLacksItems) readAgain = true;
        return;
      }
      inFlight = true;
      lastFetchAt = Date.now();
      const withItems = wantsItems();
      flightLacksItems = !withItems;
      aborter = new AbortController();
      try {
        const response = await fetch(
          `${ENDPOINT}${withItems ? "?items=1" : ""}`,
          {
            cache: "no-store",
            signal: aborter.signal,
          },
        );
        if (!response.ok) throw new Error(`HTTP ${response.status}`);
        const text = await response.text();
        hadItems = withItems;
        setError(false);
        // The same state again changes nothing on the screen, so the list does not redraw.
        if (text !== lastBody) {
          lastBody = text;
          latest.current = JSON.parse(text) as PanelResponse;
          setData(latest.current);
        }
      } catch (caught) {
        if (
          stopped ||
          (caught instanceof DOMException && caught.name === "AbortError")
        )
          return;
        setError(true);
      } finally {
        inFlight = false;
        if (readAgain) {
          readAgain = false;
          void load().then(schedule);
        }
      }
    }

    function delay() {
      const actions = latest.current?.actions ?? [];
      const viewerId = latest.current?.viewerId;
      const running = actions.filter((a) => a.state === "running");
      return pollInterval({
        actionsPageOpen: wantsItems(),
        anyRunning: running.length > 0,
        mineRunning: running.some((a) => a.author.id === viewerId),
      });
    }

    function schedule() {
      clearTimeout(timer);
      timer = undefined;
      if (stopped || !visible()) return;
      timer = setTimeout(async () => {
        timer = undefined;
        if (Date.now() - lastActivity > IDLE_AFTER_MS) {
          // 10 minutes without movement: no polling until the next movement.
          idle = true;
          return;
        }
        await load();
        schedule();
      }, delay());
    }

    /** A read on an event: at once, but not more often than every 15 s. A read that came too early waits for the gap. */
    function requestRead(mustHaveItems = false, now = false) {
      const wait = now ? 0 : lastFetchAt + MIN_FETCH_GAP_MS - Date.now();
      const itemsMissing = mustHaveItems && wantsItems() && !hadItems;
      clearTimeout(trailing);
      trailing = undefined;
      if (wait > 0 && !itemsMissing) {
        trailing = setTimeout(() => {
          trailing = undefined;
          void load().then(schedule);
        }, wait);
        return;
      }
      void load().then(schedule);
    }

    const wake = (event: Event) => {
      const now = Date.now();
      // Moving the mouse fires dozens of events a second: one a second tells as much.
      if (event.type === "mousemove" && now - lastActivity < MOUSE_THROTTLE_MS)
        return;
      lastActivity = now;
      if (idle) {
        idle = false;
        requestRead();
      }
    };
    const onVisibility = () => {
      if (visible()) {
        lastActivity = Date.now();
        idle = false;
        requestRead();
      } else {
        // Hidden: nothing is read until the tab is visible again.
        clearTimeout(timer);
        clearTimeout(trailing);
        timer = undefined;
        trailing = undefined;
        aborter?.abort();
      }
    };

    request.current = (now) => requestRead(false, now);
    navigated.current = () => requestRead(true);

    const activity = [
      "pointerdown",
      "keydown",
      "scroll",
      "touchstart",
      "mousemove",
    ] as const;
    for (const name of activity)
      window.addEventListener(name, wake, { passive: true, capture: true });
    document.addEventListener("visibilitychange", onVisibility);
    requestRead();

    return () => {
      stopped = true;
      clearTimeout(timer);
      clearTimeout(trailing);
      aborter?.abort();
      for (const name of activity)
        window.removeEventListener(name, wake, { capture: true });
      document.removeEventListener("visibilitychange", onVisibility);
    };
  }, []);

  // Navigation reads at once (within the 15 s gap), and at once when a page that needs the items has just opened.
  useEffect(() => navigated.current(), [pathname]);

  const registry = useMemo(
    () => ({
      register(registration: PageRegistration) {
        pages.current.add(registration);
        navigated.current();
        return () => {
          pages.current.delete(registration);
        };
      },
    }),
    [],
  );

  const state = useMemo<BackgroundActionsState>(
    () => ({
      data,
      customerService: data && (data.customerService ?? null),
      error,
      refresh: (options) => request.current(options?.now),
      async loadAction(actionId) {
        const response = await fetch(
          `${ENDPOINT}?id=${encodeURIComponent(actionId)}`,
          { cache: "no-store" },
        );
        if (!response.ok) throw new Error(`HTTP ${response.status}`);
        const body = (await response.json()) as BackgroundActionsResponse;
        return body.items?.[actionId] ?? [];
      },
      pageShows: (action) =>
        [...pages.current].some((page) => page.shows(action)),
    }),
    [data, error],
  );
  return { state, registry };
}
