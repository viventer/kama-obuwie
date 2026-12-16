import type { ActionResult } from "@/server/action";

/**
 * The saves of one document: one at a time, each with the newest revision. Without React and without the module, so
 * the card (a change is a stage) and the import (a change is the whole list of models) share it.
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

/** `conflict` is the code CONFLICT of an action, see `answerOf`. */
export type SaveAnswer<R> =
  | { ok: true; data: R }
  | { ok: false; conflict: boolean; message: string };

export async function answerOf<R>(
  call: Promise<ActionResult<R>>,
): Promise<SaveAnswer<R>> {
  const result = await call;
  if (result.ok) return result;
  const { code, message } = result.error;
  return { ok: false, conflict: code === "CONFLICT", message };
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
   */
  run<T extends R>(
    operation: (revision: number) => Promise<SaveAnswer<T>>,
  ): Promise<SaveAnswer<T> | null>;
  hasUnsaved(): boolean;
  /** The document was read again. Ignored while changes wait, because they belong to the older one. */
  reset(revision: number): boolean;
};

type Waiting<C> = { change: C; resolve: Array<(saved: boolean) => void> };

export function createSaveQueue<C, R extends { revision: number }>({
  revision: initial,
  delayMs,
  send,
  onStatus,
  onSaved,
}: {
  revision: number;
  /** The pause in typing that starts a save. */
  delayMs: number;
  send(change: C, revision: number): Promise<SaveAnswer<R>>;
  onStatus(status: SaveStatus): void;
  /** After every success, also of `run`. `isLast` is false when newer changes already wait. */
  onSaved(data: R, isLast: boolean): void;
}): SaveQueue<C, R> {
  let revision = initial;
  let status: SaveStatus = { kind: "saved" };
  let timer: ReturnType<typeof setTimeout> | undefined;
  let chain: Promise<unknown> = Promise.resolve();
  let active = 0;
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
    call: () => Promise<SaveAnswer<T>>,
  ): Promise<SaveAnswer<T>> {
    const answer = await call().catch(
      (): SaveAnswer<T> => ({
        ok: false,
        conflict: false,
        message: "Brak połączenia z serwerem.",
      }),
    );
    if (answer.ok) {
      revision = answer.data.revision;
      onSaved(answer.data, waiting.size === 0);
    }
    return answer;
  }

  const refuse = (entry: Waiting<C>) => {
    for (const resolve of entry.resolve.splice(0)) resolve(false);
  };

  /** Tries every key once, so a refused stage does not hold back the others. */
  async function sendWaiting(): Promise<boolean> {
    const refused = new Set<Waiting<C>>();
    let failure: string | null = null;
    while (status.kind !== "conflict") {
      const next = [...waiting].find(([, entry]) => !refused.has(entry));
      if (!next) break;
      const [key, entry] = next;
      waiting.delete(key);
      setStatus({ kind: "saving" });
      const answer = await ask(() => send(entry.change, revision));
      if (answer.ok) {
        for (const resolve of entry.resolve) resolve(true);
        continue;
      }
      const newer = waiting.get(key);
      if (newer && !answer.conflict) {
        // The newer data replaces the refused one, and its save answers for both.
        newer.resolve.unshift(...entry.resolve);
        continue;
      }
      if (!newer) waiting.set(key, entry);
      refuse(entry);
      refused.add(entry);
      if (answer.conflict) stop(answer.message);
      else failure = answer.message;
    }
    if (status.kind === "conflict") return false;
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
      if (status.kind === "conflict") return Promise.resolve(false);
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
    async run(operation) {
      clearTimeout(timer);
      return enqueue(async () => {
        if (!(await sendWaiting())) return null;
        const answer = await ask(() => operation(revision));
        if (!answer.ok && answer.conflict) stop(answer.message);
        return answer;
      });
    },
    hasUnsaved: () => waiting.size > 0 || active > 0,
    reset(next) {
      if (waiting.size > 0 || active > 0 || next <= revision) return false;
      revision = next;
      setStatus({ kind: "saved" });
      return true;
    },
  };
}
