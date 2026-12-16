import type { ActionResult } from "@/server/action";
import { MAX_LOST_SAVES, type SaveBasis } from "./action-schemas";

/**
 * The saves of one document: one at a time, each with the newest revision. Without React, so the card (a change is a
 * stage) and the import (a change is the whole list of models) share it.
 *
 * An answer can get lost after the server saved. The same data then goes again with the same `saveId`. Newer data goes
 * with a new one and with the lost ones in `lostSaveIds`, so the server knows the document was changed by this window.
 */

export type SaveStatus =
  | { kind: "saved" }
  /** Waits for a pause in typing, or is being sent. */
  | { kind: "saving" }
  /** The changes are kept. `retry` or the next change sends them again. */
  | { kind: "failed"; message: string }
  /**
   * Final: the document changed in another window, somebody else edits it, or it is being published. This window can
   * only be refreshed.
   */
  | { kind: "conflict"; message: string };

/**
 * conflict: the code CONFLICT of an action. refused: any other refusal, nothing was saved. unknown: no answer or an
 * unexpected error, so it may be saved.
 */
export type SaveAnswer<R> =
  | { ok: true; data: R }
  | {
      ok: false;
      reason: "conflict" | "refused" | "unknown";
      message: string;
    };

const REASONS = { CONFLICT: "conflict", INTERNAL: "unknown" } as const;

export async function answerOf<R>(
  call: Promise<ActionResult<R>>,
): Promise<SaveAnswer<R>> {
  const result = await call;
  if (result.ok) return result;
  const { code, message } = result.error;
  const reason =
    code === "CONFLICT" || code === "INTERNAL" ? REASONS[code] : "refused";
  return { ok: false, reason, message };
}

export type SaveQueue<C, R> = {
  /**
   * Takes the newest data under a key and replaces data of the same key that was not sent yet. Resolves when this or
   * newer data of the key is saved: true, or false when it was not. Never rejects.
   */
  save(key: string, change: C): Promise<boolean>;
  /** Sends what waits, now. True when everything is saved. */
  flush(): Promise<boolean>;
  retry(): Promise<boolean>;
  /**
   * Another operation that changes the revision, e.g. "Gotowe". Runs after the waiting changes, and not at all when they
   * cannot be saved: then null. Its refusal comes back to the caller; only a conflict also changes the status.
   *
   * `key` names the operation with everything it sends: after a lost answer the same key repeats the same operation,
   * so the server does it once.
   */
  run<T extends R>(
    key: string,
    operation: (basis: SaveBasis) => Promise<SaveAnswer<T>>,
  ): Promise<SaveAnswer<T> | null>;
  hasUnsaved(): boolean;
  /**
   * The document was read again. False when the older one stays: changes still wait, or the read one is older. The same
   * revision is taken, because an operation can change more than its answer says, e.g. the colors.
   */
  reset(revision: number): boolean;
  /** The card is gone: nothing is sent any more. */
  close(): void;
};

type Waiting<C> = {
  change: C;
  resolve: Array<(saved: boolean) => void>;
  /** From the first attempt on. */
  saveId?: string;
};

export function createSaveQueue<C, R extends { revision: number }>({
  revision: initial,
  windowId,
  delayMs,
  send,
  onStatus,
  onSaved,
}: {
  revision: number;
  windowId: string;
  /** The pause in typing that starts a save. */
  delayMs: number;
  send(change: C, basis: SaveBasis): Promise<SaveAnswer<R>>;
  onStatus(status: SaveStatus): void;
  /** After every success, also of `run`. `isLast` is false when newer changes already wait. */
  onSaved(data: R, isLast: boolean): void;
}): SaveQueue<C, R> {
  let revision = initial;
  let status: SaveStatus = { kind: "saved" };
  let timer: ReturnType<typeof setTimeout> | undefined;
  let chain: Promise<unknown> = Promise.resolve();
  let active = 0;
  let isClosed = false;
  /** The order is the order of sending. Any success proves what the server has, so it clears both. */
  let lostSaveIds: string[] = [];
  const lostRuns = new Map<string, string>();
  const waiting = new Map<string, Waiting<C>>();

  const setStatus = (next: SaveStatus) => {
    status = next;
    onStatus(next);
  };

  /** One operation after another, whatever the result of the previous one. */
  function enqueue<T>(work: () => Promise<T>): Promise<T> {
    active += 1;
    const result = chain.then(work).finally(() => {
      active -= 1;
    });
    chain = result.catch(() => {});
    return result;
  }

  async function ask<T extends R>(
    saveId: string,
    call: (basis: SaveBasis) => Promise<SaveAnswer<T>>,
  ): Promise<SaveAnswer<T>> {
    const answer = await call({
      revision,
      saveId,
      lostSaveIds,
      windowId,
    }).catch(
      (): SaveAnswer<T> => ({
        ok: false,
        reason: "unknown",
        message: "Brak połączenia z serwerem.",
      }),
    );
    if (answer.ok) {
      revision = answer.data.revision;
      lostSaveIds = [];
      lostRuns.clear();
      onSaved(answer.data, waiting.size === 0);
    } else if (answer.reason === "unknown")
      lostSaveIds = [
        ...lostSaveIds.filter((lost) => lost !== saveId),
        saveId,
      ].slice(-MAX_LOST_SAVES);
    return answer;
  }

  const refuse = (entry: Waiting<C>) => {
    for (const resolve of entry.resolve.splice(0)) resolve(false);
  };

  /** Tries every key once, so a refused stage does not hold back the others. */
  async function sendWaiting(): Promise<boolean> {
    const refused = new Set<Waiting<C>>();
    let failure: string | null = null;
    while (status.kind !== "conflict" && !isClosed) {
      const next = [...waiting].find(([, entry]) => !refused.has(entry));
      if (!next) break;
      const [key, entry] = next;
      waiting.delete(key);
      setStatus({ kind: "saving" });
      entry.saveId ??= crypto.randomUUID();
      const answer = await ask(entry.saveId, (basis) =>
        send(entry.change, basis),
      );
      if (answer.ok) {
        for (const resolve of entry.resolve) resolve(true);
        continue;
      }
      const newer = waiting.get(key);
      if (newer && answer.reason !== "conflict") {
        // The newer data replaces this one, and its save answers for both.
        newer.resolve.unshift(...entry.resolve);
        continue;
      }
      if (!newer) waiting.set(key, entry);
      refuse(entry);
      refused.add(entry);
      if (answer.reason === "conflict") stop(answer.message);
      else failure = answer.message;
    }
    if (status.kind === "conflict" || isClosed) return false;
    if (failure !== null) setStatus({ kind: "failed", message: failure });
    else if (status.kind !== "saved") setStatus({ kind: "saved" });
    return failure === null;
  }

  function stop(message: string): void {
    clearTimeout(timer);
    setStatus({ kind: "conflict", message });
    for (const entry of waiting.values()) refuse(entry);
  }

  function flush(): Promise<boolean> {
    clearTimeout(timer);
    return enqueue(sendWaiting);
  }

  return {
    flush,
    retry: flush,
    save(key, change) {
      if (status.kind === "conflict" || isClosed) return Promise.resolve(false);
      return new Promise((resolve) => {
        const earlier = waiting.get(key);
        waiting.set(key, {
          change,
          resolve: [...(earlier?.resolve ?? []), resolve],
        });
        setStatus({ kind: "saving" });
        clearTimeout(timer);
        timer = setTimeout(flush, delayMs);
      });
    },
    async run(key, operation) {
      clearTimeout(timer);
      return enqueue(async () => {
        if (!(await sendWaiting())) return null;
        const saveId = lostRuns.get(key) ?? crypto.randomUUID();
        const answer = await ask(saveId, operation);
        if (!answer.ok && answer.reason === "unknown")
          lostRuns.set(key, saveId);
        if (!answer.ok && answer.reason === "conflict") stop(answer.message);
        return answer;
      });
    },
    hasUnsaved: () => waiting.size > 0 || active > 0,
    reset(next) {
      if (waiting.size > 0 || active > 0 || isClosed || next < revision)
        return false;
      if (next === revision) return status.kind !== "conflict";
      revision = next;
      setStatus({ kind: "saved" });
      return true;
    },
    close() {
      isClosed = true;
      clearTimeout(timer);
      for (const entry of waiting.values()) refuse(entry);
    },
  };
}
