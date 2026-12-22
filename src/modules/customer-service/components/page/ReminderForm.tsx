"use client";

import {
  Bell,
  Calendar as CalendarIcon,
  Check,
  TriangleAlert,
} from "lucide-react";
import { useState } from "react";
import { Button } from "@/components/admin/ui/button";
import { Calendar } from "@/components/admin/ui/calendar";
import { Textarea } from "@/components/ui/textarea";
import { useToast } from "@/hooks/useToast";
import { addCalendarDays } from "@/lib/datetime";
import { useFocusRequest } from "@/modules/customer-service/hooks/useFocusRequest";
import { NOTE_MAX } from "@/modules/customer-service/schemas";
import type { ThreadView } from "@/modules/customer-service/types";
import { usePageEnvironment } from "./environment";
import { dayOf, weekdayDate } from "./format";
import { Notice, Reason } from "./Notice";
import { BAD } from "./styles";
import { addWorkingDays } from "./workdays";

export type ReminderOutcome =
  | { kind: "REMINDER"; day: string }
  | { kind: "RESOLVED" };

/** The day of a calendar cell and back: `react-day-picker` works with dates in the local zone of the browser. */
const dateOf = (day: string): Date => {
  const [year, month, date] = day.split("-").map(Number);
  return new Date(year, month - 1, date);
};
const dayOfDate = (date: Date): string =>
  `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;

/** K19: a claim without a decision is not resolved by us: the decision is made here or in Allegro. */
export const RESOLVE_REASON =
  "Dostępne po decyzji: uznaj reklamację tutaj albo odrzuć ją w Allegro.";
export const isUndecidedClaim = (thread: ThreadView): boolean =>
  thread.claim !== null && thread.claim.decision === null;

/**
 * The note of a thread, two quick days and the calendar. Used in the pop-up "Przypomnij" and in "Co dalej" (with
 * "Rozwiązane"). A reminder after the due date of a decision is allowed, with a warning (decision of 2026-12-14).
 */
export default function ReminderForm({
  thread,
  idPrefix,
  initialDay,
  withResolve,
  focusName,
  onDone,
}: {
  thread: ThreadView;
  idPrefix: string;
  /** The preview opens the calendar with this day chosen. */
  initialDay?: string;
  withResolve: boolean;
  /** The element that takes the first focus, e.g. the note in the pop-up. */
  focusName?: string;
  onDone: (outcome: ReminderOutcome) => void;
}) {
  const { actions, now, afterAction } = usePageEnvironment();
  const { showToast } = useToast();
  const focus = useFocusRequest();
  const today = dayOf(now);
  const tomorrow = addCalendarDays(today, 1);
  const inTwoWorkingDays = addWorkingDays(today, 2);
  const [note, setNote] = useState(thread.note?.text ?? "");
  const [isCalendarOpen, setIsCalendarOpen] = useState(
    initialDay !== undefined,
  );
  const [chosen, setChosen] = useState<string | null>(initialDay ?? null);
  const [isSaving, setIsSaving] = useState(false);

  const dueDay = thread.claim?.decisionDueAt
    ? dayOf(thread.claim.decisionDueAt)
    : null;
  const isAfterDue = (day: string | null) =>
    day !== null && dueDay !== null && isUndecidedClaim(thread) && day > dueDay;

  const trimmed = note.trim();
  const noteInput =
    trimmed === (thread.note?.text ?? "") ? undefined : trimmed || null;

  async function remind(day: string) {
    if (isSaving) return;
    setIsSaving(true);
    const result = await actions
      .setReminder({
        threadId: thread.row.id,
        day,
        note: trimmed === "" ? null : trimmed,
      })
      .catch(() => null);
    setIsSaving(false);
    afterAction();
    if (!result?.ok) {
      showToast(
        result?.error.message ?? "Nie udało się ustawić przypomnienia.",
        "error",
      );
      return;
    }
    onDone({ kind: "REMINDER", day });
  }

  async function resolve() {
    if (isSaving) return;
    setIsSaving(true);
    const result = await actions
      .resolveThread({ threadId: thread.row.id, note: noteInput })
      .catch(() => null);
    setIsSaving(false);
    afterAction();
    if (!result?.ok) {
      showToast(
        result?.error.message ??
          "Nie udało się oznaczyć sprawy jako rozwiązanej.",
        "error",
      );
      return;
    }
    onDone({ kind: "RESOLVED" });
  }

  const undecided = isUndecidedClaim(thread);
  return (
    <div className="flex flex-col gap-2">
      <div className="space-y-1">
        <label htmlFor={`${idPrefix}-note`} className="text-sm font-medium">
          Notatka do wątku{" "}
          <span className="font-normal text-muted-foreground">
            (opcjonalnie, widać ją w wątku i na liście)
          </span>
        </label>
        <Textarea
          id={`${idPrefix}-note`}
          data-focus={focusName}
          value={note}
          maxLength={NOTE_MAX}
          placeholder="np. czekamy na odpowiedź DPD"
          className="min-h-16"
          onChange={(event) => setNote(event.target.value)}
        />
      </div>
      <div className="flex flex-wrap items-center gap-2">
        {withResolve && (
          <span className="inline-flex flex-col gap-1">
            <Button
              type="button"
              variant="important"
              data-focus="resolve"
              disabled={undecided || isSaving}
              aria-describedby={
                undecided ? `${idPrefix}-resolve-reason` : undefined
              }
              onClick={resolve}
            >
              <Check aria-hidden />
              Rozwiązane
            </Button>
            {undecided && (
              <Reason id={`${idPrefix}-resolve-reason`}>
                {RESOLVE_REASON}
              </Reason>
            )}
          </span>
        )}
        {withResolve && (
          <span className="text-sm text-muted-foreground">
            albo przypomnij:
          </span>
        )}
        <Button
          type="button"
          data-focus={undecided ? "tomorrow" : undefined}
          disabled={isSaving}
          onClick={() => remind(tomorrow)}
        >
          <Bell aria-hidden />
          Jutro, {weekdayDate(tomorrow)}
        </Button>
        <Button
          type="button"
          disabled={isSaving}
          onClick={() => remind(inTwoWorkingDays)}
        >
          Za 2 dni robocze, {weekdayDate(inTwoWorkingDays)}
        </Button>
        <Button
          type="button"
          variant="ghost"
          data-focus={`${idPrefix}-other-day`}
          aria-expanded={isCalendarOpen}
          onClick={() => {
            setIsCalendarOpen((open) => !open);
            // The calendar is the next thing to use; closing it leaves the focus on this button.
            focus(isCalendarOpen ? `${idPrefix}-other-day` : `${idPrefix}-day`);
          }}
        >
          <CalendarIcon aria-hidden />
          Inna data
        </Button>
      </div>
      {isCalendarOpen && (
        <fieldset
          data-focus={`${idPrefix}-day`}
          tabIndex={-1}
          className="flex min-w-0 flex-col gap-2 rounded-xs border p-1 outline-none focus-visible:ring-2 focus-visible:ring-ring"
        >
          <legend className="sr-only">Wybierz dzień przypomnienia</legend>
          <Calendar
            mode="single"
            required={false}
            selected={chosen ? dateOf(chosen) : undefined}
            defaultMonth={dateOf(chosen ?? tomorrow)}
            disabled={{ before: dateOf(tomorrow) }}
            onSelect={(date) => setChosen(date ? dayOfDate(date) : null)}
          />
          {isAfterDue(chosen) && dueDay && (
            <Notice
              tone="bad"
              role="status"
              icon={<TriangleAlert aria-hidden className={BAD} />}
            >
              <p>
                <b>To po terminie decyzji {weekdayDate(dueDay)}.</b> Po terminie
                Allegro uzna reklamację automatycznie.
              </p>
            </Notice>
          )}
          <div className="flex flex-wrap items-center justify-between gap-2 px-2 pb-1">
            <span className="text-xs text-muted-foreground">
              {chosen
                ? `Wróci ${weekdayDate(chosen)} o 7:00.`
                : "Wybierz dzień."}
            </span>
            <Button
              type="button"
              variant="important"
              disabled={chosen === null || isSaving}
              onClick={() => chosen && remind(chosen)}
            >
              <Bell aria-hidden />
              {chosen ? `Przypomnij ${weekdayDate(chosen)}` : "Przypomnij"}
            </Button>
          </div>
        </fieldset>
      )}
    </div>
  );
}
