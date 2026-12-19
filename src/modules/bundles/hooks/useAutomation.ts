"use client";

import { useRouter } from "next/navigation";
import {
  useEffect,
  useEffectEvent,
  useOptimistic,
  useRef,
  useState,
  useTransition,
} from "react";
import { useRunAction } from "@/hooks/useRunAction";
import {
  cancelAutomationRunAction,
  confirmAutomationRunAction,
  setBundleAutomationAction,
  startAutomationRunAction,
} from "../actions";
import {
  lastRunText,
  SKIP_TEXT,
  skippedTotal,
} from "../components/automation-texts";
import type { AutomationPreview, BundleAutomationView } from "../schemas";
import type { useAutomationDialog } from "./useAutomationDialog";

/** While a check works the page reads itself again this often: it is not an action of F9, nothing else tells. */
const REREAD_MS = 5000;

/** The focus goes back to these when the button that opened a window is gone. */
export const SWITCH_ID = "bundle-automation-switch";
export const RUN_BUTTON_ID = "bundle-automation-run";

/** Tells the person of the page what a refused or lost confirmation was. */
export type ConfirmResult = { ok: true } | { ok: false; error: string };

/**
 * The automation part of the page: its switch, its run and the windows. The server decides what is locked, the page only
 * follows `view.state`.
 */
export function useAutomation({
  view,
  dialog,
  otherWindowOpen,
  readActions,
  say,
  showModel,
}: {
  view: BundleAutomationView;
  dialog: ReturnType<typeof useAutomationDialog>;
  /** A window of the manual part is open: a check that ends now does not open a second one. */
  otherWindowOpen: boolean;
  /** Reads the background actions now: while none is known to run, their poll comes only once a minute. */
  readActions: () => void;
  /** The one line of the page for screen readers. */
  say: (text: string) => void;
  /** Opens the row of a model on the manual list. False: it is not there. */
  showModel: (key: string) => boolean;
}) {
  const router = useRouter();
  const runAction = useRunAction();
  const { settings, state, issues, nextNight } = view;
  const status = state?.status ?? null;
  const lastRun = settings?.lastRun ?? null;

  const [enabled, setEnabled] = useOptimistic(settings?.enabled ?? false);
  const [saving, startSaving] = useTransition();
  const [starting, startStarting] = useTransition();
  const [rereading, startRereading] = useTransition();
  /** The check this page started: only here the confirmation opens by itself. */
  const [ownRunId, setOwnRunId] = useState<string | null>(null);
  /** The checks whose end was already told or shown. */
  const handled = useRef(new Set<string>());

  const checking = status === "checking" || starting;
  const working = checking || status === "publishing";
  /** What the switch and "Uruchom teraz" cannot do. */
  const locked = working || status === "manual";

  // ---------- Reading the page again ----------

  useEffect(() => {
    if (status !== "checking") return;
    const timer = setInterval(() => router.refresh(), REREAD_MS);
    return () => clearInterval(timer);
  }, [status, router]);

  /** A refusal can mean that work started outside this page, so the page reads itself again. */
  const run: typeof runAction = async (action) => {
    const result = await runAction(action);
    if (!result) startRereading(() => router.refresh());
    return result;
  };

  // ---------- The run that ended while the page was open ----------

  const busy = status === "checking" || status === "publishing";
  const [seen, setSeen] = useState({
    busy,
    runId: lastRun?.runId ?? null,
    running: lastRun?.status === "running",
  });
  /** The run that ended while the page was open: "Przed chwilą". */
  const [justFinishedId, setJustFinishedId] = useState<string | null>(null);
  if (seen.busy !== busy) {
    setSeen({
      busy,
      runId: lastRun?.runId ?? null,
      running: lastRun?.status === "running",
    });
    if (
      !busy &&
      lastRun &&
      lastRun.status !== "running" &&
      (lastRun.runId !== seen.runId || seen.running)
    )
      setJustFinishedId(lastRun.runId);
  }

  const announce = useEffectEvent(() => {
    if (!lastRun || lastRun.runId !== justFinishedId) return;
    say(`Zakończono. ${lastRunText(lastRun, issues, "Przed chwilą").text}`);
  });
  useEffect(() => {
    if (justFinishedId) announce();
  }, [justFinishedId]);

  // ---------- The confirmation of a run ----------

  const preview = state?.status === "ready" ? state.preview : null;

  const openRun = (shown: AutomationPreview) =>
    dialog.show({ type: "run", preview: shown }, RUN_BUTTON_ID);

  // The check of this page is ready: its person decides at once. The others are told. Once per check.
  const previewId = preview?.runId ?? null;
  const onReady = useEffectEvent((runId: string) => {
    handled.current.add(runId);
    if (runId === ownRunId && !otherWindowOpen && !dialog.open && preview)
      openRun(preview);
    else say("Sprawdzenie gotowe. Zobacz, co się zmieni");
  });
  useEffect(() => {
    if (previewId && !handled.current.has(previewId)) onReady(previewId);
  }, [previewId, ownRunId]);

  const confirmRun = async (runId: string): Promise<ConfirmResult> => {
    // Not through `run`: the window shows the refusal itself.
    const result = await confirmAutomationRunAction({ runId }).catch(
      () => null,
    );
    // Also after a lost answer: the publishing may have started.
    readActions();
    if (result?.ok) {
      say("Uruchomienie rozpoczęte, działa w tle.");
      return { ok: true };
    }
    startRereading(() => router.refresh());
    return {
      ok: false,
      error: result
        ? result.error.message
        : "Brak odpowiedzi serwera. Spróbuj ponownie.",
    };
  };

  const cancelRun = async (runId: string) => {
    if (await run(cancelAutomationRunAction({ runId })))
      say("Anulowano. Nic się nie zmieniło.");
  };

  // ---------- The switch and the button ----------

  const save = (next: boolean) => {
    say("");
    startSaving(async () => {
      setEnabled(next);
      if (await run(setBundleAutomationAction({ enabled: next })))
        say(next ? "Automat włączony." : "Automat wyłączony.");
    });
  };

  const toggle = (next: boolean) => {
    if (locked || saving) return;
    // Switching on asks first, switching off does not.
    if (next) dialog.show({ type: "enable", nextNight }, SWITCH_ID);
    else save(false);
  };

  /** A check that waits for a decision is decided first: its link "Zobacz, co się zmieni" is next to the button. */
  const runLocked = locked || preview !== null;

  const start = () => {
    if (runLocked) return;
    say("");
    startStarting(async () => {
      const result = await run(startAutomationRunAction());
      if (result) {
        setOwnRunId(result.data.runId);
        say("Sprawdzam oferty i zestawy. Możesz wyjść z tej strony.");
      }
    });
  };

  const seeChanges = () => {
    if (preview) openRun(preview);
  };

  // ---------- The rest ----------

  const showSkipped = () => {
    if (!lastRun) return;
    dialog.show(
      {
        type: "skipped",
        models: lastRun.skippedModels.map(({ name, reason }) => ({
          name,
          reason: SKIP_TEXT[reason],
        })),
        total: Math.max(lastRun.skippedModels.length, skippedTotal(lastRun)),
      },
      RUN_BUTTON_ID,
    );
  };

  const checkModel = (key: string) => {
    if (!showModel(key)) dialog.show({ type: "missing" }, RUN_BUTTON_ID);
  };

  const retry = () => startRereading(() => router.refresh());

  return {
    enabled,
    locked,
    runLocked,
    checking,
    /** Why the manual "Przygotuj propozycje" and "Opublikuj" wait, or undefined. */
    manualBlocked: checking
      ? "Automat sprawdza oferty. Poczekaj na koniec."
      : status === "publishing"
        ? "Automat publikuje zestawy. Poczekaj na koniec."
        : undefined,
    rereading,
    justFinished: justFinishedId,
    toggle,
    start,
    seeChanges,
    showSkipped,
    checkModel,
    retry,
    save,
    confirmRun,
    cancelRun,
  };
}
