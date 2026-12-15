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

export type PollEntry = {
  key: string;
  /** The field generates, so it is read every 2 s. */
  polling: boolean;
  /** One read is wanted now (`refresh`). */
  readNow: boolean;
  /**
   * Answers to reads with an id up to this one are dropped: they were sent before something the person did on this
   * page (a click on "Generuj ponownie", the answer of an action) and would bring back an older state.
   */
  staleUpTo: number;
  receive(view: AiProposalView, limits: AiLimits): void;
};

const entries = new Set<PollEntry>();
let readCount = 0;
let timer: ReturnType<typeof setTimeout> | undefined;
let inFlight = false;
let readAgain = false;
let aborter: AbortController | undefined;

/** The id of the last read sent. A read sent later has a higher one. */
export const lastReadId = (): number => readCount;

const visible = () => document.visibilityState === "visible";
const hasPolling = () => [...entries].some((entry) => entry.polling);

function cancelTimer() {
  clearTimeout(timer);
  timer = undefined;
}

/** Waits for the next read. A pending wait stays: events that come often do not push the read away. */
function schedule() {
  if (timer !== undefined || !hasPolling() || !visible()) return;
  timer = setTimeout(() => void tick(), POLL_MS);
}

async function readKeys(keys: string[], asked: PollEntry[]) {
  const id = ++readCount;
  aborter = new AbortController();
  try {
    const response = await fetch(
      `${ENDPOINT}?keys=${keys.map(encodeURIComponent).join(",")}`,
      { cache: "no-store", signal: aborter.signal },
    );
    if (!response.ok) return;
    const body = (await response.json()) as {
      proposals?: AiProposalView[];
      limits?: AiLimits;
    };
    const { proposals, limits } = body;
    if (!Array.isArray(proposals) || !limits) return;
    for (const entry of asked) {
      if (!entries.has(entry) || id <= entry.staleUpTo) continue;
      const view = proposals.find(({ subjectKey }) => subjectKey === entry.key);
      if (view) entry.receive(view, limits);
    }
  } catch {
    // A failed read (network, a deployment in progress, an unmount) is not the end: the next read comes in 2 s.
  }
}

async function tick() {
  cancelTimer();
  if (inFlight) {
    readAgain = true;
    return;
  }
  inFlight = true;
  try {
    const asked = [...entries].filter(
      (entry) => entry.polling || entry.readNow,
    );
    for (const entry of asked) entry.readNow = false;
    const keys = [...new Set(asked.map((entry) => entry.key))];
    for (let from = 0; from < keys.length; from += MAX_KEYS) {
      const chunk = keys.slice(from, from + MAX_KEYS);
      await readKeys(
        chunk,
        asked.filter((entry) => chunk.includes(entry.key)),
      );
    }
  } finally {
    inFlight = false;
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
  if (visible() && hasPolling()) void tick();
};

/** Takes part in the page read. Returns the function that leaves it. */
export function registerEntry(entry: PollEntry): () => void {
  if (entries.size === 0) {
    document.addEventListener("visibilitychange", onVisibility);
  }
  entries.add(entry);
  schedule();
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
