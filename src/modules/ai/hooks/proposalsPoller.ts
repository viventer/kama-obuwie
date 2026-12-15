import type { AiLimits, AiProposalView } from "@/server/ai/types";

/**
 * The one read of AI fields for the whole page (F0 spec §5.4). Every `useAiProposal` registers an entry. While at least
 * one field generates, one request asks for the fields that generate, every 2 s, at most 50 keys in it, and the next
 * request starts only after the previous one ended. It stops when no field generates and when the last entry goes away.
 * A route and not a server action, the documented exception in docs/architecture.md: the browser runs server actions
 * one at a time, so a slow poll would hold up the clicks of the person.
 */

const ENDPOINT = "/api/ai/proposals";
export const POLL_MS = 2_000;
export const MAX_KEYS = 50;
const READ_TIMEOUT_MS = 10_000;
/** A read that someone asked for (`refresh`) and failed is repeated this many times, then dropped. */
const MAX_FAILED_READS = 5;

export type PollEntry = {
  key: string;
  /** The field generates, so it is read every 2 s. */
  polling: boolean;
  /** One read is wanted now (`refresh`). */
  readNow: boolean;
  /** Failed reads in a row of the one that was asked for. */
  failedReads: number;
  /**
   * Answers to reads with an id up to this one are dropped: they were sent before something the person did on this
   * page (a click on "Generuj ponownie", the answer of an action) and would bring back an older state.
   */
  staleUpTo: number;
  /** `view` is null for a field that was not in this read: it gets only the limits of the person. */
  receive(view: AiProposalView | null, limits: AiLimits): void;
  /** The session is gone (401, 403): the field cannot be read any more, so it must not stay "generating". */
  lost(): void;
};

const entries = new Set<PollEntry>();
/**
 * Keys that this tab started or refreshed. After "Wstecz" Next shows the page from the memory of the browser, with the
 * state from before the click, so these fields are read once when they mount. A page that was only opened reads nothing.
 */
const touched = new Set<string>();
let readCount = 0;
let timer: ReturnType<typeof setTimeout> | undefined;
let inFlight = false;
let readAgain = false;
let aborter: AbortController | undefined;

/** The id of the last read sent. A read sent later has a higher one. */
export const lastReadId = (): number => readCount;

/** The field changed on this page, so a page restored from memory is out of date. */
export const touch = (key: string): void => {
  touched.add(key);
};

const visible = () => document.visibilityState === "visible";
const hasWork = () =>
  [...entries].some((entry) => entry.polling || entry.readNow);

function cancelTimer() {
  clearTimeout(timer);
  timer = undefined;
}

/** Waits for the next read. A pending wait stays: events that come often do not push the read away. */
function schedule() {
  if (timer !== undefined || !hasWork() || !visible()) return;
  timer = setTimeout(() => void tick(), POLL_MS);
}

type ReadResult = "ok" | "failed" | "denied";

async function readKeys(keys: string[]): Promise<ReadResult> {
  const id = ++readCount;
  aborter = new AbortController();
  try {
    const response = await fetch(
      `${ENDPOINT}?keys=${keys.map(encodeURIComponent).join(",")}`,
      {
        cache: "no-store",
        signal: AbortSignal.any([
          aborter.signal,
          AbortSignal.timeout(READ_TIMEOUT_MS),
        ]),
      },
    );
    if (response.status === 401 || response.status === 403) return "denied";
    if (!response.ok) return "failed";
    const body = (await response.json()) as {
      proposals?: AiProposalView[];
      limits?: AiLimits;
    };
    const { proposals, limits } = body;
    if (!Array.isArray(proposals) || !limits) return "failed";
    // The limits are the person's, so every field of the page gets them; a field gets the view of its key.
    for (const entry of [...entries]) {
      if (id <= entry.staleUpTo) continue;
      const view = proposals.find(({ subjectKey }) => subjectKey === entry.key);
      entry.receive(view ?? null, limits);
    }
    return "ok";
  } catch {
    // The network, a timeout, a deployment in progress or an unmount: the next read comes in 2 s.
    return "failed";
  }
}

/** The session ended: nothing can be read, so nothing waits for a result any more. */
function stopAll() {
  for (const entry of [...entries]) {
    const wasPolling = entry.polling;
    entry.polling = false;
    entry.readNow = false;
    if (wasPolling) entry.lost();
  }
}

async function tick() {
  cancelTimer();
  if (inFlight) {
    readAgain = true;
    return;
  }
  inFlight = true;
  let denied = false;
  try {
    const asked = [...entries].filter(
      (entry) => entry.polling || entry.readNow,
    );
    const oneOff = asked.filter((entry) => entry.readNow);
    for (const entry of oneOff) entry.readNow = false;
    const keys = [...new Set(asked.map((entry) => entry.key))];
    for (let from = 0; from < keys.length && !denied; from += MAX_KEYS) {
      const chunk = keys.slice(from, from + MAX_KEYS);
      const result = await readKeys(chunk);
      denied = result === "denied";
      for (const entry of oneOff.filter(({ key }) => chunk.includes(key))) {
        if (result !== "failed") {
          entry.failedReads = 0;
        } else if (++entry.failedReads < MAX_FAILED_READS) {
          entry.readNow = true;
        } else {
          entry.failedReads = 0;
        }
      }
    }
  } finally {
    inFlight = false;
  }
  if (denied) {
    readAgain = false;
    stopAll();
    return;
  }
  if (readAgain) {
    readAgain = false;
    void tick();
    return;
  }
  schedule();
}

const onVisibility = () => {
  cancelTimer();
  // A tab that comes back reads at once: the result may have arrived while it was hidden.
  if (visible() && hasWork()) void tick();
};

/** Takes part in the page read. Returns the function that leaves it. */
export function registerEntry(entry: PollEntry): () => void {
  if (entries.size === 0) {
    document.addEventListener("visibilitychange", onVisibility);
  }
  entries.add(entry);
  if (touched.has(entry.key)) readNow(entry);
  else schedule();
  return () => {
    entries.delete(entry);
    if (entries.size > 0) return;
    cancelTimer();
    aborter?.abort();
    readAgain = false;
    document.removeEventListener("visibilitychange", onVisibility);
  };
}

/** An entry started to generate. */
export const wake = schedule;

/** One read of this entry now, in turn with the others (`refresh`). */
export function readNow(entry: PollEntry) {
  entry.readNow = true;
  void tick();
}
