import { LoaderCircle, Play } from "lucide-react";
import { Button } from "@/components/admin/ui/button";
import { Switch } from "@/components/ui/switch";
import { RUN_BUTTON_ID, SWITCH_ID } from "../hooks/useAutomation";
import type { BundleAutomationView } from "../schemas";
import { lastRunText, skippedLabel, whenLabel } from "./automation-texts";
import { seasonLabel } from "./format";

/** `aria-disabled` keeps the focus on a button that has just been used, `disabled` would drop it. */
const ARIA_DISABLED =
  "aria-disabled:cursor-not-allowed aria-disabled:opacity-50";

const LINK_BUTTON =
  "cursor-pointer text-muted-foreground underline underline-offset-4 hover:text-foreground";

const Busy = ({ children }: { children: React.ReactNode }) => (
  <p className="flex items-center justify-end gap-1.5 max-lg:justify-start">
    <LoaderCircle
      aria-hidden
      className="size-3.5 animate-spin motion-reduce:animate-none"
    />
    {children}
  </p>
);

/** The switch, the season and "Uruchom teraz" with the result of the last run. */
export default function AutomationBar({
  view,
  enabled,
  checking,
  locked,
  runLocked,
  justFinished,
  readAt,
  onToggle,
  onRun,
  onSeeChanges,
  onShowSkipped,
}: {
  view: BundleAutomationView;
  enabled: boolean;
  /** The check of a run works, or this page has just started it. */
  checking: boolean;
  /** Neither the switch nor the button can be used: a run or manual work goes on. */
  locked: boolean;
  /** The button alone waits too while a check waits for a decision. */
  runLocked: boolean;
  /** The run that ended while the page was open. */
  justFinished: string | null;
  /** When the server read the page: "Dziś" is the same on the server and in the browser. */
  readAt: number;
  onToggle: (enabled: boolean) => void;
  onRun: () => void;
  onSeeChanges: () => void;
  onShowSkipped: () => void;
}) {
  const { settings, state, issues } = view;
  const run = settings?.lastRun ?? null;
  const status = checking ? "checking" : (state?.status ?? "idle");
  const when =
    run && run.runId === justFinished
      ? "Przed chwilą"
      : run
        ? whenLabel(run.startedAt, readAt)
        : "";
  const last = lastRunText(run, issues, when);

  let result: React.ReactNode;
  switch (status) {
    case "publishing": {
      const { finished, total } =
        state?.status === "publishing" ? state : { finished: 0, total: 0 };
      result = (
        <Busy>
          Trwa uruchomienie, zestaw {Math.min(finished + 1, total)} z {total}.
          Możesz wyjść z tej strony.
        </Busy>
      );
      break;
    }
    case "checking":
      result = (
        <>
          <p>{last.text}</p>
          <Busy>Sprawdzam oferty i zestawy… Możesz wyjść z tej strony.</Busy>
        </>
      );
      break;
    case "ready":
      result = (
        <>
          <p>{last.text}</p>
          <p>
            Sprawdzenie gotowe.{" "}
            <button
              type="button"
              className={LINK_BUTTON}
              onClick={onSeeChanges}
            >
              Zobacz, co się zmieni
            </button>
          </p>
        </>
      );
      break;
    case "expired":
      result = (
        <>
          <p>{last.text}</p>
          <p>Oferty zmieniły się od sprawdzenia. Uruchom ponownie.</p>
        </>
      );
      break;
    case "manual":
      result = (
        <>
          <p>{last.text}</p>
          <p>
            {state?.status === "manual" && state.work === "check"
              ? "Trwa przygotowywanie propozycji. Poczekaj na koniec."
              : "Trwa ręczna publikacja. Poczekaj na jej koniec."}
          </p>
        </>
      );
      break;
    default:
      result = (
        <>
          <p>{last.text}</p>
          {last.nothingNew && <p>Nie ma nowych modeli.</p>}
          {last.skipped > 0 && (
            <button
              type="button"
              className={LINK_BUTTON}
              onClick={onShowSkipped}
            >
              {skippedLabel(last.skipped)}
            </button>
          )}
        </>
      );
  }

  return (
    <div className="flex flex-wrap items-start gap-x-10 gap-y-5 rounded-xs border bg-card px-5 py-4 text-sm">
      <div className="flex flex-col gap-2">
        <span id="automation-label" className="font-medium leading-none">
          Automat
        </span>
        <div className="flex min-h-8 items-center gap-2">
          <Switch
            id={SWITCH_ID}
            checked={enabled}
            disabled={locked}
            onCheckedChange={onToggle}
            aria-labelledby="automation-label automation-text"
          />
          <span id="automation-text">Co noc o 4:00</span>
        </div>
        {!enabled && (
          <p className="max-w-sm text-muted-foreground">
            Wyłączony. Obecne zestawy zostają bez zmian.
          </p>
        )}
      </div>

      <div className="flex flex-col gap-2">
        <span className="font-medium leading-none">Sezon automatu</span>
        <div className="flex min-h-8 items-center">
          {seasonLabel(view.season)}, według kalendarza
        </div>
      </div>

      <div className="ml-auto flex flex-col items-end gap-2 text-right max-lg:ml-0 max-lg:items-start max-lg:text-left">
        <Button
          id={RUN_BUTTON_ID}
          type="button"
          variant="important"
          aria-disabled={runLocked}
          aria-describedby="automation-result"
          className={ARIA_DISABLED}
          onClick={() => {
            if (!runLocked) onRun();
          }}
        >
          <Play aria-hidden />
          Uruchom teraz
        </Button>
        <div id="automation-result" className="max-w-lg text-muted-foreground">
          {result}
        </div>
      </div>
    </div>
  );
}
