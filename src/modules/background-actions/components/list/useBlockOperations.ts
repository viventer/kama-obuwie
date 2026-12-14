"use client";

import { useState } from "react";
import { useRunAction } from "@/hooks/useRunAction";
import { useToast } from "@/hooks/useToast";
import {
  confirmItem,
  markResolved,
  resolveWarning,
  retryFailed,
  retryItems,
  runSkipped,
  stopAction,
} from "@/modules/background-actions/actions";
import type {
  ActionSummary,
  RetryOutcome,
} from "@/server/background-actions/types";

export type BlockOperations = ReturnType<typeof useBlockOperations>;

const NO_ANSWER = "Brak odpowiedzi serwera. Odśwież stronę i sprawdź wynik.";

/**
 * The panel actions of one action block. Each one asks the server and then reads the state again, so the block shows the
 * result without waiting for the next poll. Keys that wait for an answer are in `pending`: no second click on them.
 */
export function useBlockOperations(
  action: ActionSummary,
  {
    onChanged,
    announce,
  }: { onChanged: () => void; announce: (m: string) => void },
) {
  const run = useRunAction();
  const { showToast } = useToast();
  const [pending, setPending] = useState<ReadonlySet<string>>(new Set());

  const guarded = async <T>(
    keys: string[],
    call: () => Promise<{ data: T } | null>,
  ): Promise<T | null> => {
    setPending((now) => new Set([...now, ...keys]));
    try {
      const result = await call();
      onChanged();
      return result ? result.data : null;
    } finally {
      setPending((now) => new Set([...now].filter((k) => !keys.includes(k))));
    }
  };

  /** Someone else already retries these: say who, the item starts once. */
  const reportOutcome = ({ retried, alreadyActive }: RetryOutcome) => {
    for (const { by } of alreadyActive.slice(0, 1)) {
      const message = `${by?.name ?? "Ktoś"} już to ponawia`;
      showToast(message);
      announce(message);
    }
    if (!alreadyActive.length && retried.length)
      announce(`Ponowiono: ${retried.length}`);
  };

  const input = { actionId: action.id };

  return {
    pending,
    /** "Ponów", "Ponów poprawione (N)", "Nie wykonało się, ponów". */
    retry: async (keys: string[]) => {
      const outcome = await guarded(keys, () =>
        run(retryItems({ ...input, keys }), "Nie udało się ponowić"),
      );
      if (outcome) reportOutcome(outcome);
    },
    /** "Ponów nieudane": the server skips data errors and "needs check". */
    retryFailed: async () => {
      const outcome = await guarded(["@action"], () =>
        run(retryFailed(input), "Nie udało się ponowić"),
      );
      if (outcome) reportOutcome(outcome);
    },
    /** The error text of the service for the dialog, or null when the number was accepted. */
    confirm: async (key: string, number?: string): Promise<string | null> => {
      setPending((now) => new Set([...now, key]));
      try {
        const result = await confirmItem({ ...input, key, number }).catch(
          () => null,
        );
        if (!result) return NO_ANSWER;
        if (!result.ok) return result.error.message;
        onChanged();
        return null;
      } finally {
        setPending((now) => new Set([...now].filter((k) => k !== key)));
      }
    },
    resolveWarning: (key: string) =>
      guarded([key], () =>
        run(resolveWarning({ ...input, key }), "Nie udało się wykonać"),
      ),
    stop: () =>
      guarded(["@action"], () =>
        run(stopAction(input), "Nie udało się zatrzymać"),
      ),
    runSkipped: () =>
      guarded(["@action"], () =>
        run(runSkipped(input), "Nie udało się uruchomić pominiętych"),
      ),
    markResolved: () =>
      guarded(["@action"], () =>
        run(markResolved(input), "Nie udało się oznaczyć jako załatwione"),
      ),
  };
}
