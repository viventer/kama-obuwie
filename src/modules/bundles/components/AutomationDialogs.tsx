"use client";

import { LoaderCircle } from "lucide-react";
import { useRef, useState } from "react";
import { buttonVariants } from "@/components/admin/ui/button";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { cn } from "@/lib/utils";
import { BAD, SPIN } from "@/modules/background-actions/components/list/status";
import type { ConfirmResult } from "../hooks/useAutomation";
import type {
  AutomationWindow,
  useAutomationDialog,
} from "../hooks/useAutomationDialog";
import type { AutomationPreview } from "../schemas";
import { countLabel, MODEL_FORMS, nightWord } from "./automation-texts";

const ARIA_DISABLED =
  "aria-disabled:cursor-not-allowed aria-disabled:opacity-50";

const BUNDLE_FORMS = ["zestaw", "zestawy", "zestawów"] as const;
const AUTOMATIC_FORMS = [
  "automatyczny zestaw",
  "automatyczne zestawy",
  "automatycznych zestawów",
] as const;

function RunBody({ preview }: { preview: AutomationPreview }) {
  const { bundles, models, removals, otherModels, skipped } = preview;
  return (
    <>
      <ul className="m-0 list-disc pl-5">
        <li>
          utworzy {countLabel(bundles, BUNDLE_FORMS)} dla{" "}
          {countLabel(models, ["modelu", "modeli", "modeli"])}
        </li>
        {removals > 0 && (
          <li>usunie {countLabel(removals, AUTOMATIC_FORMS)} Allegro</li>
        )}
      </ul>
      {otherModels.length > 0 && (
        <p>Usunięte zestawy znikną też z modeli: {otherModels.join(", ")}.</p>
      )}
      {removals > 0 && (
        <p>
          Usuniętych zestawów nie da się przywrócić. Jeśli nowy nie powstanie,
          model zostanie bez zestawu.
        </p>
      )}
      {skipped > 0 && <p>Pominięte modele ({skipped}) zostaną bez zmian.</p>}
    </>
  );
}

function describe(content: AutomationWindow): {
  title: string;
  body: React.ReactNode;
  action: string | null;
} {
  switch (content.type) {
    case "enable":
      return {
        title: "Włączyć automat?",
        action: "Włącz",
        body: (
          <>
            <p>
              Pierwszy przebieg {nightWord(content.nextNight)} o 4:00. Automat
              utworzy zestawy dla modeli z ostatnich 30 dni. Pominie modele
              poprawione ręcznie i te, w których część rozmiarów ma już Wasz
              zestaw.
            </p>
            <p>
              Automatyczne zestawy Allegro, które przeszkadzają, zostaną
              usunięte, także z innych modeli. Nie da się ich przywrócić.
            </p>
          </>
        ),
      };
    case "run":
      return {
        title: "Uruchomić teraz?",
        action: "Uruchom",
        body: <RunBody preview={content.preview} />,
      };
    case "skipped": {
      const cut = content.total - content.models.length;
      return {
        title: "Modele pominięte",
        action: null,
        body: (
          <>
            <ul className="m-0 max-h-64 list-disc overflow-y-auto pl-5">
              {content.models.map(({ name, reason }, index) => (
                <li key={index}>
                  {name}, {reason}
                </li>
              ))}
            </ul>
            {cut > 0 && <p>i jeszcze {countLabel(cut, MODEL_FORMS)}.</p>}
            <p>Możesz opublikować je ręcznie na liście niżej.</p>
          </>
        ),
      };
    }
    case "missing":
      return {
        title: "Nie ma tego modelu na liście",
        action: null,
        body: <p>Przygotuj propozycje, żeby opublikować zestaw ręcznie.</p>,
      };
  }
}

/**
 * The windows of the automation. Closing the confirmation of a run in any way but "Uruchom" forgets that check: its
 * counts would be old the next time.
 */
export default function AutomationDialogs({
  dialog,
  onEnable,
  onConfirmRun,
  onCancelRun,
}: {
  dialog: ReturnType<typeof useAutomationDialog>;
  onEnable: () => void;
  onConfirmRun: (runId: string) => Promise<ConfirmResult>;
  onCancelRun: (runId: string) => void;
}) {
  const { content } = dialog;
  const [sending, setSending] = useState(false);
  const [refused, setRefused] = useState<{
    runId: string;
    text: string;
  } | null>(null);
  // A second click in the same moment: the state above is not updated yet.
  const inFlight = useRef(false);
  /** The check that "Uruchom" has taken: closing the window then cancels nothing. */
  const confirmed = useRef<string | null>(null);
  if (!content) return null;
  const { title, body, action } = describe(content);
  const runId = content.type === "run" ? content.preview.runId : null;

  const close = (open: boolean) => {
    if (open || sending) return;
    if (runId && confirmed.current !== runId) onCancelRun(runId);
    dialog.close();
  };

  const confirm = async (event: React.MouseEvent) => {
    if (!runId) {
      onEnable();
      return;
    }
    // The window stays open until the server has answered: a refusal is shown in it.
    event.preventDefault();
    if (inFlight.current) return;
    inFlight.current = true;
    setSending(true);
    setRefused(null);
    const result = await onConfirmRun(runId);
    inFlight.current = false;
    setSending(false);
    if (result.ok) {
      confirmed.current = runId;
      dialog.close();
      return;
    }
    setRefused({ runId, text: result.error });
  };

  return (
    <AlertDialog open={dialog.open} onOpenChange={close}>
      <AlertDialogContent onCloseAutoFocus={dialog.restoreFocus}>
        <AlertDialogHeader>
          <AlertDialogTitle>{title}</AlertDialogTitle>
          <AlertDialogDescription asChild>
            <div className="flex flex-col gap-3 text-left">{body}</div>
          </AlertDialogDescription>
        </AlertDialogHeader>
        {refused && refused.runId === runId && (
          <p role="alert" className={cn("text-sm", BAD)}>
            {refused.text}
          </p>
        )}
        <AlertDialogFooter>
          <AlertDialogCancel
            aria-disabled={sending}
            className={cn(
              buttonVariants({ variant: "outline" }),
              ARIA_DISABLED,
            )}
          >
            {action ? "Anuluj" : "Zamknij"}
          </AlertDialogCancel>
          {action && (
            <AlertDialogAction
              aria-disabled={sending}
              aria-busy={sending}
              className={cn(
                buttonVariants({ variant: "important" }),
                ARIA_DISABLED,
              )}
              onClick={confirm}
            >
              {sending && <LoaderCircle aria-hidden className={SPIN} />}
              {action}
            </AlertDialogAction>
          )}
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}
