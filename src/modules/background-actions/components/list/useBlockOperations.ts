"use client";

import { useEffect, useState } from "react";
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
  ActionItem,
  ActionSummary,
  RetryOutcome,
} from "@/server/background-actions/types";

export type BlockOperations = ReturnType<typeof useBlockOperations>;

const NO_ANSWER = "Brak odpowiedzi serwera. Odśwież stronę i sprawdź wynik.";
/** The state is read at most every 15 s, so a key waits longer than that for the read that shows the change. */
const AWAIT_READ_MS = 30_000;
const ACTION_KEY = "@action";

/** What a read of the action or of an item shows, to tell that the change made here has arrived. */
const actionStamp = ({
  state,
  progressAt,
  counts,
  stopped,
  resolved,
}: ActionSummary) =>
  `${state}:${progressAt}:${Object.values(counts).join(",")}:${stopped?.at}:${resolved?.at}`;
const itemStamp = (item: ActionItem | undefined) =>
  item
    ? `${item.state}:${item.updatedAt}:${item.retriedAt}:${item.confirmedAt}`
    : "gone";

/** What the row is expected to come to, so it can show that while the read is awaited. */
export type Expected = "waiting" | "succeeded";
type Pending = { stamp: string; sent: boolean; expected: Expected };

/**
 * The panel actions of one action block. Each one asks the server and then reads the state again. Keys that wait for
 * an answer are in `pending`: no second click on them. After the answer they stay there until a read shows the change
 * (`awaiting`): the state is read at most every 15 s, and until then the row would go back to its old state with an
 * active button. `items` are the ones the block shows.
 */
export function useBlockOperations(
  action: ActionSummary,
  {
    onChanged,
    announce,
    items,
  }: {
    onChanged: () => void;
    announce: (m: string) => void;
    items: ActionItem[] | undefined;
  },
) {
  const run = useRunAction();
  const { showToast } = useToast();
  const [waiting, setWaiting] = useState<ReadonlyMap<string, Pending>>(
    new Map(),
  );

  const stampOf = (key: string) =>
    key === ACTION_KEY
      ? actionStamp(action)
      : itemStamp(items?.find((item) => item.key === key));
  const release = (keys: string[]) =>
    setWaiting((now) => {
      if (!keys.some((key) => now.has(key))) return now;
      const next = new Map(now);
      for (const key of keys) next.delete(key);
      return next;
    });

  // A read that shows the change ends the wait. So does the time, when the answer changed nothing visible.
  useEffect(() => {
    const arrived = [...waiting]
      .filter(([key, entry]) => entry.sent && stampOf(key) !== entry.stamp)
      .map(([key]) => key);
    if (arrived.length) release(arrived);
  });
  const sentKeys = [...waiting]
    .filter(([, entry]) => entry.sent)
    .map(([key]) => key);
  const sentSignature = sentKeys.join("|");
  useEffect(() => {
    if (!sentKeys.length) return;
    const timer = setTimeout(() => release(sentKeys), AWAIT_READ_MS);
    return () => clearTimeout(timer);
  }, [sentSignature]);

  /** `changes`: whether the answer means something will change, so the key waits for the read that shows it. */
  const guarded = async <T>(
    keys: string[],
    call: () => Promise<{ data: T } | null>,
    {
      changes = () => true,
      expected = "waiting",
    }: { changes?: (data: T) => boolean; expected?: Expected } = {},
  ): Promise<T | null> => {
    setWaiting((now) => {
      const next = new Map(now);
      for (const key of keys)
        next.set(key, { stamp: stampOf(key), sent: false, expected });
      return next;
    });
    let answer: { data: T } | null = null;
    try {
      answer = await call();
      onChanged();
      return answer ? answer.data : null;
    } finally {
      if (answer && changes(answer.data))
        setWaiting((now) => {
          const next = new Map(now);
          for (const key of keys) {
            const entry = next.get(key);
            if (entry) next.set(key, { ...entry, sent: true });
          }
          return next;
        });
      else release(keys);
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

  /** Items that someone else already retries do not change because of this click. */
  const settleOutcome = (outcome: RetryOutcome | null) => {
    if (!outcome) return;
    reportOutcome(outcome);
    release(outcome.alreadyActive.map(({ key }) => key));
  };

  return {
    /** Keys with a call in flight or a change not yet read: no second click on them. */
    pending: new Set(waiting.keys()) as ReadonlySet<string>,
    /** Keys whose call succeeded and whose change is not read yet: the row shows what is coming, not the old state. */
    awaiting: new Map(
      [...waiting].filter(([, e]) => e.sent).map(([k, e]) => [k, e.expected]),
    ) as ReadonlyMap<string, Expected>,
    /** "Ponów", "Ponów poprawione (N)", "Nie wykonało się, ponów". */
    retry: async (keys: string[]) =>
      settleOutcome(
        await guarded(
          keys,
          () => run(retryItems({ ...input, keys }), "Nie udało się ponowić"),
          { changes: (outcome) => outcome.retried.length > 0 },
        ),
      ),
    /** "Ponów nieudane": the server skips data errors and "needs check". */
    retryFailed: async () =>
      settleOutcome(
        await guarded(
          [ACTION_KEY],
          () => run(retryFailed(input), "Nie udało się ponowić"),
          { changes: (outcome) => outcome.retried.length > 0 },
        ),
      ),
    /** The error text of the service for the dialog, or null when the number was accepted. */
    confirm: async (key: string, number?: string): Promise<string | null> => {
      const refusal = { text: null as string | null };
      await guarded(
        [key],
        async () => {
          const result = await confirmItem({ ...input, key, number }).catch(
            () => null,
          );
          if (!result) refusal.text = NO_ANSWER;
          else if (!result.ok) refusal.text = result.error.message;
          return result?.ok ? { data: true } : null;
        },
        { expected: "succeeded" },
      );
      return refusal.text;
    },
    resolveWarning: (key: string) =>
      guarded(
        [key],
        () => run(resolveWarning({ ...input, key }), "Nie udało się wykonać"),
        { expected: "succeeded" },
      ),
    stop: () =>
      guarded([ACTION_KEY], () =>
        run(stopAction(input), "Nie udało się zatrzymać"),
      ),
    runSkipped: () =>
      guarded([ACTION_KEY], () =>
        run(runSkipped(input), "Nie udało się uruchomić pominiętych"),
      ),
    markResolved: () =>
      guarded([ACTION_KEY], () =>
        run(markResolved(input), "Nie udało się oznaczyć jako załatwione"),
      ),
  };
}
