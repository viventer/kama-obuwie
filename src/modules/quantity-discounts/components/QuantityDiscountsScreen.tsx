"use client";

import {
  CircleAlert,
  CloudOff,
  Info,
  LoaderCircle,
  RefreshCw,
} from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  useCallback,
  useEffect,
  useEffectEvent,
  useOptimistic,
  useState,
  useTransition,
} from "react";
import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { useRunAction } from "@/hooks/useRunAction";
import { useToast } from "@/hooks/useToast";
import { ACTIONS_PAGE } from "@/modules/background-actions/components/indicator/logic";
import {
  setAutomationAction,
  setCategoryExcludedAction,
  setPercentageAction,
  startRunAction,
  takeOverAction,
} from "@/modules/quantity-discounts/actions";
import type { CategoryPlan } from "@/modules/quantity-discounts/plan";
import type {
  QuantityDiscountsSettingsView,
  QuantityDiscountsTableView,
} from "@/modules/quantity-discounts/schemas";
import CategoryTable, { type CategoryRow } from "./CategoryTable";
import PageDialog, { type DialogContent, usePageDialog } from "./PageDialog";
import SettingsBar, { RUN_BUTTON_ID } from "./SettingsBar";
import { countLabel, failureText, lastRunText } from "./texts";
import { useFocusFallback } from "./useFocusFallback";
import { useTable } from "./useTable";

/** While a run works the page reads itself again this often. */
const REREAD_MS = 5000;
/** The browser may show a page from its memory after "Wstecz", or a tab left open since yesterday. */
const OLD_ON_MOUNT_MS = 10_000;
const OLD_ON_RETURN_MS = 60_000;

/** The focus goes here when the button that had it is gone. */
const CONTENT_ID = "quantity-discounts-content";

/** A click that the table on the screen does not show yet. `saved`: the server has it. */
type Click = { saved: boolean };

const withoutSaved = <T extends Click>(clicks: ReadonlyMap<string, T>) =>
  new Map([...clicks].filter(([, click]) => !click.saved));

/** Marks the clicks as saved, or forgets them after a failure. One clicked again in the meantime stays. */
function settle<T extends Click>(
  clicks: ReadonlyMap<string, T>,
  sent: ReadonlyMap<string, T>,
  saved: boolean,
): Map<string, T> {
  const next = new Map(clicks);
  for (const [key, click] of sent) {
    if (next.get(key) !== click) continue;
    if (saved) next.set(key, { ...click, saved });
    else next.delete(key);
  }
  return next;
}

function Placeholder({ children, ...props }: React.ComponentProps<"div">) {
  return (
    <div
      className="flex flex-col items-center gap-1 rounded-lg border px-4 py-16 text-center text-sm"
      {...props}
    >
      {children}
    </div>
  );
}

function TakeAllNotice({
  count,
  onTakeAll,
}: {
  count: number;
  onTakeAll: () => void;
}) {
  const ref = useFocusFallback(CONTENT_ID);
  return (
    <Alert className="mb-4">
      <Info aria-hidden />
      <p className="flex-1">
        {countLabel(count, ["kategoria ma", "kategorie mają", "kategorii ma"])}{" "}
        rabat założony ręcznie. Automat ich nie zmieni, dopóki go nie
        przejmiesz.
      </p>
      <Button
        ref={ref}
        type="button"
        variant="outline"
        size="sm"
        onClick={onTakeAll}
      >
        Przejmij wszystkie ({count})
      </Button>
    </Alert>
  );
}

export default function QuantityDiscountsScreen({
  settings,
  table,
  now,
}: {
  settings: QuantityDiscountsSettingsView;
  /** The read of Allegro that this render started, null while a run works. */
  table: Promise<QuantityDiscountsTableView> | null;
  /** The time of the server render, so "Dziś" is the same on the server and in the browser. */
  now: string;
}) {
  const router = useRouter();
  const runAction = useRunAction();
  const { showToast } = useToast();
  const dialog = usePageDialog();
  /** For screen readers. Emptied before every action, so the same text is read again. */
  const [said, setSaid] = useState("");

  const [enabled, setEnabled] = useOptimistic(settings.enabled);
  const [savingAutomation, startSavingAutomation] = useTransition();
  const [savingPercentage, startSavingPercentage] = useTransition();
  const [starting, startStarting] = useTransition();
  const [savingRows, startSavingRows] = useTransition();
  const [rereading, startRereading] = useTransition();
  const [toggled, setToggled] = useState<
    ReadonlyMap<string, Click & { excluded: boolean }>
  >(new Map());
  const [taken, setTaken] = useState<ReadonlyMap<string, Click>>(new Map());

  const onRead = useCallback(() => {
    setToggled(withoutSaved);
    setTaken(withoutSaved);
  }, []);
  const { loaded, forget } = useTable(table, onRead);

  const running = settings.running || starting;
  const view = running ? null : (loaded?.view ?? null);
  const data = view && !("error" in view) ? view : null;
  // A transition lasts until the new `table` is here, so there is no moment with old counts and an active button.
  const saving =
    savingAutomation ||
    savingPercentage ||
    savingRows ||
    rereading ||
    [...toggled.values(), ...taken.values()].some((click) => !click.saved);
  // The counts on the screen are older than a click or than the last read of the server.
  const recalculating = !!data && (saving || loaded?.read !== table);
  const changes = data
    ? data.changes.create + data.changes.rebuild + data.changes.remove
    : 0;

  // ---------- A run ----------

  const { running: serverRunning, lastRun } = settings;
  const lastRunAt = lastRun?.at ?? null;
  const [wasRunning, setWasRunning] = useState(serverRunning);
  /** The last run before the one that works now. */
  const [previousAt, setPreviousAt] = useState(lastRunAt);
  const [finishedAt, setFinishedAt] = useState<string | null>(null);
  /** The run ended while the page was open, and left no result: the server died in the middle. */
  const [withoutResult, setWithoutResult] = useState(false);
  if (serverRunning !== wasRunning) {
    setWasRunning(serverRunning);
    if (!serverRunning && lastRunAt !== previousAt) {
      setFinishedAt(lastRunAt);
      setSaid(`Zakończono. ${lastRunText(lastRun, now, true)}`);
    }
    setWithoutResult(!serverRunning && lastRunAt === previousAt);
  }
  if (!serverRunning && previousAt !== lastRunAt) {
    setPreviousAt(lastRunAt);
    setWithoutResult(false);
  }

  useEffect(() => {
    if (!serverRunning) return;
    const timer = setInterval(() => router.refresh(), REREAD_MS);
    return () => clearInterval(timer);
  }, [serverRunning, router]);

  const reread = useEffectEvent((olderThanMs: number) => {
    if (Date.now() - Date.parse(now) > olderThanMs) {
      startRereading(() => router.refresh());
    }
  });
  useEffect(() => {
    reread(OLD_ON_MOUNT_MS);
    const onReturn = () => {
      if (document.visibilityState === "visible") reread(OLD_ON_RETURN_MS);
    };
    document.addEventListener("visibilitychange", onReturn);
    return () => document.removeEventListener("visibilitychange", onReturn);
  }, []);

  // ---------- Actions ----------

  /** A refusal can mean that a run started outside this page, so the page reads itself again. */
  const run: typeof runAction = async (action) => {
    const result = await runAction(action);
    if (!result) startRereading(() => router.refresh());
    return result;
  };

  const toggleAutomation = (next: boolean) => {
    setSaid("");
    startSavingAutomation(async () => {
      setEnabled(next);
      if (await run(setAutomationAction({ enabled: next }))) {
        setSaid("Zapisano.");
      }
    });
  };

  const savePercentage = (percentage: number) => {
    setSaid("");
    startSavingPercentage(async () => {
      if (await run(setPercentageAction({ percentage }))) setSaid("Zapisano.");
    });
  };

  const toggleCategory = (categoryId: string, excluded: boolean) => {
    setSaid("");
    const sent = new Map([[categoryId, { excluded, saved: false }]]);
    setToggled((clicks) => new Map([...clicks, ...sent]));
    startSavingRows(async () => {
      const done = await run(
        setCategoryExcludedAction({ categoryId, excluded }),
      );
      setToggled((clicks) => settle(clicks, sent, !!done));
      if (done) setSaid("Zapisano.");
    });
  };

  const take = (rows: CategoryRow[]) => {
    setSaid("");
    const sent = new Map(
      rows.map(({ plan }) => [plan.categoryId, { saved: false }]),
    );
    setTaken((clicks) => new Map([...clicks, ...sent]));
    startSavingRows(() => sendTake(rows, sent));
  };

  const sendTake = async (
    rows: CategoryRow[],
    sent: ReadonlyMap<string, Click>,
  ) => {
    const result = await run(takeOverAction({ categoryIds: [...sent.keys()] }));
    setTaken((clicks) => settle(clicks, sent, !!result));
    if (!result) return;

    const done = new Set(result.data.categoryIds);
    const left = rows.filter(({ plan }) => !done.has(plan.categoryId));
    if (left.length > 0) {
      showToast(
        `Nie przejęto rabatów: ${left.map(({ name }) => name).join(", ")}. Zmieniły się w Allegro.`,
        "error",
      );
    }
    const passed = rows.filter(({ plan }) => done.has(plan.categoryId));
    if (passed.length === 1) {
      setSaid(`Przejęto rabat kategorii ${passed[0].name}.`);
    } else if (passed.length > 1) {
      setSaid(`Przejęto rabaty ${passed.length} kategorii.`);
    }
  };

  const confirm = (content: DialogContent) => {
    if (content.type === "run") {
      setSaid("");
      startStarting(async () => {
        await run(startRunAction());
      });
    }
    if (content.type === "take") take([content.row]);
    if (content.type === "takeAll") take(content.rows);
  };

  const retry = () => {
    forget();
    router.refresh();
    document.getElementById(CONTENT_ID)?.focus();
  };

  // ---------- The page ----------

  const takenIds = new Set(taken.keys());
  const takeable =
    data?.categories.filter(
      ({ plan }) => plan.canTakeOver && !takenIds.has(plan.categoryId),
    ) ?? [];
  const excluded = (plan: CategoryPlan) =>
    toggled.get(plan.categoryId)?.excluded ?? plan.excluded;
  const failure = running ? null : failureText(lastRun);

  let content: React.ReactNode;
  if (running) {
    content = (
      <Placeholder role="status">
        <LoaderCircle
          aria-hidden
          className="mb-2 size-8 animate-spin motion-reduce:animate-none"
        />
        <p>Trwa uruchomienie</p>
        <p className="text-muted-foreground">
          Zwykle trwa do kilku minut. Możesz wyjść z tej strony.
        </p>
      </Placeholder>
    );
  } else if (!view) {
    content = (
      <div role="status">
        <p className="text-sm text-muted-foreground">
          Pobieram oferty i rabaty z Allegro…
        </p>
        {Array.from({ length: 8 }, (_, index) => (
          <Skeleton key={index} className="mx-3 my-5 h-5" />
        ))}
      </div>
    );
  } else if ("error" in view) {
    content = (
      <Placeholder role="alert">
        <CloudOff aria-hidden className="mb-2 size-8" />
        <p>Nie udało się pobrać ofert z Allegro</p>
        <p className="text-muted-foreground">
          {view.error} Rabaty nie zostały zmienione.
        </p>
        <Button type="button" className="mt-3" onClick={retry}>
          <RefreshCw aria-hidden />
          Spróbuj ponownie
        </Button>
      </Placeholder>
    );
  } else if (view.categories.length === 0) {
    content = (
      <Placeholder>
        <p>Brak aktywnych ofert na Allegro</p>
        <p className="text-muted-foreground">
          Kategorie pojawią się po wystawieniu ofert.
        </p>
      </Placeholder>
    );
  } else {
    content = (
      <>
        {takeable.length > 1 && (
          <TakeAllNotice
            count={takeable.length}
            onTakeAll={() =>
              dialog.show({ type: "takeAll", rows: takeable }, CONTENT_ID)
            }
          />
        )}
        <CategoryTable
          categories={view.categories}
          excluded={excluded}
          taking={takenIds}
          recalculating={recalculating}
          onToggle={toggleCategory}
          onTake={(row) => dialog.show({ type: "take", row }, CONTENT_ID)}
          onShowSkipped={(skipped) =>
            dialog.show({ type: "skipped", skipped }, CONTENT_ID)
          }
        />
      </>
    );
  }

  return (
    <div className="flex flex-col gap-6">
      <div>
        <h1 className="text-2xl font-medium">Rabaty ilościowe</h1>
        <p className="text-sm text-muted-foreground">
          −{settings.percentage}% na tańszą z dwóch par z tej samej kategorii
          Allegro.
        </p>
      </div>
      {withoutResult && !running && (
        <Alert role="alert">
          <Info aria-hidden />
          <p className="flex-1">
            Uruchomienie skończyło się bez wyniku. Jeśli zostało przerwane,
            system ponowi je w ciągu kilku minut.
          </p>
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => startRereading(() => router.refresh())}
          >
            Sprawdź ponownie
          </Button>
        </Alert>
      )}
      {failure && (
        <Alert variant="destructive" role="alert">
          <CircleAlert aria-hidden />
          <p className="flex-1">{failure}</p>
          <Button asChild variant="outline" size="sm">
            <Link href={ACTIONS_PAGE}>Akcje w tle</Link>
          </Button>
        </Alert>
      )}
      <SettingsBar
        enabled={enabled}
        percentage={settings.percentage}
        locked={running}
        savingPercentage={savingPercentage}
        lastRun={lastRunText(
          lastRun,
          now,
          finishedAt !== null && finishedAt === lastRunAt,
        )}
        canRun={!running && !recalculating && changes > 0}
        recalculating={recalculating}
        nothingToChange={!!data && data.categories.length > 0 && changes === 0}
        onToggleAutomation={toggleAutomation}
        onSavePercentage={savePercentage}
        onRun={() => {
          if (data) {
            dialog.show({ type: "run", changes: data.changes }, RUN_BUTTON_ID);
          }
        }}
      />
      <section
        id={CONTENT_ID}
        aria-label="Kategorie"
        tabIndex={-1}
        className="rounded-lg outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50"
      >
        {content}
      </section>
      <PageDialog
        dialog={dialog}
        percentage={settings.percentage}
        onConfirm={confirm}
      />
      <p className="sr-only" role="status">
        {said}
      </p>
    </div>
  );
}
