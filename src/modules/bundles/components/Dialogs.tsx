"use client";

import { LoaderCircle } from "lucide-react";
import { useRef, useState } from "react";
import { Button } from "@/components/admin/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { cn } from "@/lib/utils";
import { BAD, SPIN } from "@/modules/background-actions/components/list/status";
import { startPublishAction } from "../actions";
import type { StartPublishInput } from "../schemas";
import { pluralForm, SET_FORMS } from "./format";
import type { PublishSummary } from "./model";

/** What the confirmation shows and sends, fixed when it opens: the data of the page may change while it is open. */
export type PublishRequest = {
  input: StartPublishInput;
  summary: PublishSummary;
};

export function ConfirmPublishDialog({
  open,
  request,
  onClose,
  onStarted,
  onRefused,
  onCloseAutoFocus,
}: {
  open: boolean;
  /** Stays while the window closes. */
  request: PublishRequest;
  onClose: () => void;
  onStarted: () => void;
  /** A refusal or no answer: the data of the page may be old. */
  onRefused: () => void;
  onCloseAutoFocus: (event: Event) => void;
}) {
  const [sending, setSending] = useState(false);
  const [failed, setFailed] = useState<{ id: string; text: string } | null>(
    null,
  );
  // A second click in the same moment: the state above is not updated yet.
  const inFlight = useRef(false);
  const { input, summary } = request;
  const {
    sets,
    models,
    removedBundles,
    removedFrom,
    withoutBundle: others,
  } = summary;

  const send = async () => {
    if (inFlight.current) return;
    inFlight.current = true;
    setSending(true);
    setFailed(null);
    // The same window sends the same id, so a lost answer never becomes a second action.
    const result = await startPublishAction(input).catch(() => null);
    inFlight.current = false;
    setSending(false);
    if (result?.ok) {
      onStarted();
      return;
    }
    onRefused();
    setFailed({
      id: input.id,
      text: result
        ? result.error.message
        : "Brak odpowiedzi serwera. Spróbuj ponownie.",
    });
  };

  return (
    <Dialog open={open} onOpenChange={(next) => !next && !sending && onClose()}>
      <DialogContent
        className="max-h-[calc(100svh-4rem)]!"
        onCloseAutoFocus={onCloseAutoFocus}
      >
        <DialogHeader className="pr-10">
          <DialogTitle>
            Opublikować {sets} {pluralForm(sets, SET_FORMS)}?
          </DialogTitle>
          <DialogDescription>
            Zestawy będą bez rabatu i wyświetlą się tylko w ofertach nowych
            modeli. Publikacja działa w tle, możesz wyjść z tej strony.
          </DialogDescription>
        </DialogHeader>
        <div className="flex min-h-0 flex-col gap-2 overflow-y-auto text-sm">
          <p>
            Dotyczy {models}{" "}
            {pluralForm(models, ["modelu", "modeli", "modeli"])}.
          </p>
          {removedBundles > 0 && (
            <>
              <p className="font-medium">
                Najpierw usuniemy {removedBundles}{" "}
                {pluralForm(removedBundles, [
                  "automatyczny zestaw",
                  "automatyczne zestawy",
                  "automatycznych zestawów",
                ])}{" "}
                Allegro z modeli:
              </p>
              <ul className="m-0 list-disc pl-5">
                {removedFrom.map((name) => (
                  <li key={name}>{name}</li>
                ))}
              </ul>
              {others.length > 0 && (
                <p>
                  Bez zestawu {others.length === 1 ? "zostanie" : "zostaną"}{" "}
                  też: {others.join(", ")}.
                </p>
              )}
              <p className="text-muted-foreground">
                Allegro nie pozwala utworzyć nowego zestawu, dopóki stary
                istnieje. Usuniętego nie da się przywrócić. Jeśli nowy nie
                powstanie, model będzie bez zestawu do czasu poprawki.
              </p>
            </>
          )}
        </div>
        {failed?.id === input.id && (
          <p role="alert" className={cn("text-sm", BAD)}>
            {failed.text}
          </p>
        )}
        <DialogFooter>
          <Button
            type="button"
            variant="outline"
            disabled={sending}
            onClick={onClose}
          >
            Anuluj
          </Button>
          <Button
            type="button"
            variant="important"
            className="aria-disabled:cursor-default aria-disabled:opacity-50"
            aria-disabled={sending}
            aria-busy={sending}
            onClick={send}
          >
            {sending && <LoaderCircle aria-hidden className={SPIN} />}
            Opublikuj
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

/** Shown only when new proposals would drop corrections. */
export function PrepareAgainDialog({
  open,
  models,
  onClose,
  onConfirm,
  onCloseAutoFocus,
}: {
  open: boolean;
  /** The models with corrections, as they were when the window opened. */
  models: string[];
  onClose: () => void;
  onConfirm: () => void;
  onCloseAutoFocus: (event: Event) => void;
}) {
  return (
    <Dialog open={open} onOpenChange={(next) => !next && onClose()}>
      <DialogContent onCloseAutoFocus={onCloseAutoFocus}>
        <DialogHeader className="pr-10">
          <DialogTitle>Przygotować propozycje od nowa?</DialogTitle>
          <DialogDescription>
            Nowe propozycje zastąpią obecne. Przepadną poprawki w modelach:{" "}
            {models.join(", ")}.
          </DialogDescription>
        </DialogHeader>
        <DialogFooter>
          <Button type="button" variant="outline" onClick={onClose}>
            Anuluj
          </Button>
          <Button type="button" variant="important" onClick={onConfirm}>
            Przygotuj od nowa
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
