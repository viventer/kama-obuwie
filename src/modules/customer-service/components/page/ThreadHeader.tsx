"use client";

import { Bell, Check } from "lucide-react";
import { useState } from "react";
import { Button } from "@/components/admin/ui/button";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/admin/ui/popover";
import { useToast } from "@/hooks/useToast";
import type { ThreadView } from "@/modules/customer-service/types";
import { usePageEnvironment } from "./environment";
import ReminderForm, {
  isUndecidedClaim,
  type ReminderOutcome,
} from "./ReminderForm";

/**
 * The buttons of the head of a thread. "Rozwiązane" of a claim without a decision is not here: the decision is made
 * first, and the button waits (with its reason) in "Co dalej" (K19).
 */
export default function ThreadHeader({
  thread,
  isReminderOpen,
  initialDay,
  onReminderOpenChange,
  onNoReplyNeeded,
  onOutcome,
}: {
  thread: ThreadView;
  isReminderOpen: boolean;
  initialDay?: string;
  onReminderOpenChange: (isOpen: boolean) => void;
  onNoReplyNeeded: () => void;
  onOutcome: (outcome: ReminderOutcome) => void;
}) {
  const { actions, afterAction } = usePageEnvironment();
  const { showToast } = useToast();
  const [isWorking, setIsWorking] = useState(false);
  const { row } = thread;
  if (row.state === "CLOSED") return null;

  async function run(
    action: () => Promise<{ ok: boolean; error?: { message: string } } | null>,
    onDone: () => void,
  ) {
    if (isWorking) return;
    setIsWorking(true);
    const result = await action().catch(() => null);
    setIsWorking(false);
    afterAction();
    if (!result?.ok) {
      showToast(
        result?.error?.message ?? "Nie udało się zapisać zmiany.",
        "error",
      );
      return;
    }
    onDone();
  }

  const isToAnswer = row.state === "TO_REPLY" || row.state === "REMINDER";
  return (
    <div className="relative flex flex-wrap items-start gap-2">
      {row.tab === "MESSAGES"
        ? isToAnswer && (
            <Button
              type="button"
              variant="outline"
              disabled={isWorking}
              onClick={() =>
                run(
                  () => actions.markNoReplyNeeded({ threadId: row.id }),
                  onNoReplyNeeded,
                )
              }
            >
              <Check aria-hidden />
              Nie wymaga odpowiedzi
            </Button>
          )
        : row.state !== "RESOLVED" &&
          !isUndecidedClaim(thread) && (
            <Button
              type="button"
              variant="outline"
              disabled={isWorking}
              onClick={() =>
                run(
                  () => actions.resolveThread({ threadId: row.id }),
                  () => onOutcome({ kind: "RESOLVED" }),
                )
              }
            >
              <Check aria-hidden />
              Rozwiązane
            </Button>
          )}
      <Popover open={isReminderOpen} onOpenChange={onReminderOpenChange}>
        <PopoverTrigger asChild>
          <Button type="button" variant="outline" data-focus="remind">
            <Bell aria-hidden />
            Przypomnij
          </Button>
        </PopoverTrigger>
        <PopoverContent
          align="end"
          aria-label="Przypomnij o tej sprawie"
          className="w-[min(34rem,90vw)] space-y-2"
          onOpenAutoFocus={(event) => {
            event.preventDefault();
            document
              .querySelector<HTMLElement>('[data-focus="reminder-note"]')
              ?.focus();
          }}
        >
          <p className="font-medium">Przypomnij o tej sprawie</p>
          <p className="text-sm text-muted-foreground">
            Do tego dnia zostaje na dole „W toku”, wyszarzona. Wróci na górę
            kolejki o 7:00.
          </p>
          <ReminderForm
            thread={thread}
            idPrefix="popover"
            initialDay={initialDay}
            withResolve={false}
            focusName="reminder-note"
            onDone={(outcome) => {
              onReminderOpenChange(false);
              onOutcome(outcome);
            }}
          />
        </PopoverContent>
      </Popover>
    </div>
  );
}
