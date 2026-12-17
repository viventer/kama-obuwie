"use client";

import { useEffect, useRef, useState } from "react";
import { useRunAction } from "@/hooks/useRunAction";
import type { ActionResult } from "@/server/action";
import type { ProposalFix } from "@/server/ai/schemas";
import type {
  AiLimits,
  AiProposalState,
  AiProposalView,
  AiVersionView,
  RequestProposalResult,
} from "@/server/ai/types";
import {
  type AiMedia,
  activeLimit,
  isGenerating,
  type LocalGeneration,
  newestVersion,
  type Refusal,
  resetsAtOf,
  snapshotOf,
} from "./proposalState";
import {
  lastReadId,
  type PollEntry,
  readNow,
  registerEntry,
  touch,
  wake,
} from "./proposalsPoller";

export type UseAiProposalOptions = {
  subjectKey: string;
  /** From `getProposals` in the server component of the page. */
  initial: { proposal: AiProposalView; limits: AiLimits };
  /** The generate action of the feature, with its own input filled in. `fix` only for a correction. */
  generate(fix?: ProposalFix): Promise<ActionResult<RequestProposalResult>>;
  /** "image" for a field of F5: its own limit of images and texts of the bar. */
  media?: AiMedia;
};

export type AiProposalControls = {
  /** From the options, for the bar. Absent: "text". */
  media?: AiMedia;
  /** For the version that is shown: PROPOSAL or ACCEPTED changes with `select`. */
  state: AiProposalState;
  versions: AiVersionView[];
  /** The version that is shown. A new version is shown as soon as it arrives. Null when there is none. */
  selected: AiVersionView | null;
  accepted: AiProposalView["accepted"];
  /** The instruction being carried out, only in FIXING. */
  instruction: string | null;
  /** A refusal (`status: "LIMIT"`) stays as LIMIT until its `resetsAt` or `refresh`, also when a later poll says OK. */
  limits: AiLimits;
  /** A call of the generate action is on its way: the buttons are off. */
  pending: boolean;
  select(n: number): void;
  /** The first generation, and "Spróbuj ponownie" after an error. */
  generate(): void;
  /** "Popraw": corrects the version that is shown. */
  fix(instruction: string): void;
  regenerate(): void;
  /** Reads the state of this field once and drops a kept refusal. The feature calls it after its accept action. */
  refresh(): void;
};

type HookState = {
  /** The field this state is about. Another `subjectKey` starts it again. */
  key: string;
  /** The last state read from the server, or `initial`. */
  server: { proposal: AiProposalView; limits: AiLimits };
  userSelected: number | null;
  generation: LocalGeneration | null;
  refusal: Refusal | null;
  pending: boolean;
};

const freshState = (
  key: string,
  initial: UseAiProposalOptions["initial"],
): HookState => ({
  key,
  server: initial,
  userSelected: null,
  generation: null,
  refusal: null,
  pending: false,
});

/** `setTimeout` takes at most 2^31 − 1 ms (24.8 days), and a month is longer. */
const MAX_TIMEOUT_MS = 2_147_483_647;
/** A limit that the server still reports after its time: the clock of the server may be a little behind. */
const RENEWAL_RETRY_MS = 30_000;

/**
 * The state of one AI field. All fields of a page share one poll of `GET /api/ai/proposals`, every 2 s. It asks only for
 * the fields that generate, at most 50 keys in one request, and stops when none is left.
 *
 * A bar whose `subjectKey` changes (a title per colour) starts again from `initial` of the new key.
 */
export function useAiProposal({
  subjectKey,
  initial,
  generate,
  media = "text",
}: UseAiProposalOptions): AiProposalControls {
  const run = useRunAction();
  // The key whose action is on its way, so a second click on the same field is refused.
  const asking = useRef<string | null>(null);
  const currentKey = useRef(subjectKey);
  // The last correction sent from here, for "Spróbuj ponownie" after a failed one. Gone after a page refresh.
  const lastFix = useRef<{ key: string; fix: ProposalFix } | null>(null);
  const [stored, setStored] = useState(() => freshState(subjectKey, initial));
  let state = stored;
  if (stored.key !== subjectKey) {
    state = freshState(subjectKey, initial);
    setStored(state);
  }

  /** A change of the state of the field `key`, dropped when the hook is about another field by now. */
  const [update] = useState(
    () => (key: string, change: (current: HookState) => HookState) =>
      setStored((current) => (current.key === key ? change(current) : current)),
  );

  // One object for the whole life of the component: the poller keeps it and changes its fields.
  const [entry] = useState<PollEntry>(() => ({
    key: subjectKey,
    polling: false,
    readNow: false,
    failedReads: 0,
    staleUpTo: 0,
    receive: (proposal, limits) =>
      setStored((previous) => {
        if (!proposal) {
          return { ...previous, server: { ...previous.server, limits } };
        }
        // An answer about the field that was shown before the key changed.
        if (proposal.subjectKey !== previous.key) return previous;
        const arrived =
          newestVersion(proposal) !== newestVersion(previous.server.proposal);
        // A correction that worked is done with.
        if (arrived) lastFix.current = null;
        return {
          ...previous,
          server: { proposal, limits },
          // What this page started is now in the answer. A new version is shown as soon as it arrives.
          generation: null,
          userSelected: arrived ? null : previous.userSelected,
        };
      }),
    lost: () =>
      setStored((previous) => ({
        ...previous,
        generation: null,
        server: {
          ...previous.server,
          proposal: { ...previous.server.proposal, state: "ERROR" },
        },
      })),
  }));

  const snapshot = snapshotOf({
    proposal: state.server.proposal,
    limits: state.server.limits,
    userSelected: state.userSelected,
    generation: state.generation,
    refusal: state.refusal,
  });
  const generating = isGenerating(snapshot.state);

  useEffect(() => {
    currentKey.current = subjectKey;
    entry.key = subjectKey;
    // Reads that were sent for the field shown before are about another one.
    entry.staleUpTo = lastReadId();
    entry.readNow = false;
    entry.failedReads = 0;
    return registerEntry(entry);
  }, [entry, subjectKey]);

  useEffect(() => {
    entry.polling = generating;
    if (generating) wake();
  }, [entry, generating]);

  function refresh() {
    touch(subjectKey);
    entry.staleUpTo = lastReadId();
    update(subjectKey, (current) => ({ ...current, refusal: null }));
    readNow(entry);
  }

  // A limit ends at its `resetsAt`: one clock, then a read, so the buttons come back on an open tab.
  const scope = activeLimit(snapshot.limits, media);
  const resetsAt = scope ? resetsAtOf(snapshot.limits, scope) : null;
  useEffect(() => {
    if (!resetsAt) return;
    let timeout: ReturnType<typeof setTimeout> | undefined;
    const arm = () => {
      const wait = Date.parse(resetsAt) - Date.now();
      if (wait > 0) {
        // A month does not fit in one timeout: wait in parts.
        timeout = setTimeout(arm, Math.min(wait, MAX_TIMEOUT_MS));
        return;
      }
      refresh();
      timeout = setTimeout(arm, RENEWAL_RETRY_MS);
    };
    arm();
    return () => clearTimeout(timeout);
  }, [scope, resetsAt, subjectKey]);

  async function start(fix?: ProposalFix) {
    const key = subjectKey;
    // A second click before the action answers would ask for a second generation.
    if (asking.current === key) return;
    asking.current = key;
    touch(key);
    entry.staleUpTo = lastReadId();
    update(key, (current) => ({ ...current, pending: true }));
    const result = await run(generate(fix));
    if (asking.current === key) asking.current = null;
    // The answer is about a field that is not shown any more: it must not change this one.
    if (currentKey.current !== key) return;
    entry.staleUpTo = lastReadId();
    if (!result) {
      // The answer may have been lost after the server started the generation: read how it is.
      update(key, (current) => ({ ...current, pending: false }));
      readNow(entry);
      return;
    }
    const proposal = result.data;
    update(key, (current) => ({
      ...current,
      pending: false,
      refusal:
        proposal.status === "LIMIT"
          ? { scope: proposal.scope, resetsAt: proposal.resetsAt }
          : null,
      generation:
        proposal.status === "GENERATING"
          ? { instruction: fix?.instruction ?? null }
          : current.generation,
    }));
  }

  const retried =
    lastFix.current?.key === subjectKey ? lastFix.current.fix : undefined;

  return {
    ...snapshot,
    media,
    pending: state.pending,
    select: (n) =>
      update(subjectKey, (current) => ({ ...current, userSelected: n })),
    // "Spróbuj ponownie" repeats a correction that failed, as it was.
    generate: () => void start(retried),
    regenerate: () => {
      lastFix.current = null;
      void start();
    },
    fix: (instruction) => {
      if (!snapshot.selected) return;
      const fix = { instruction, basedOn: snapshot.selected.n };
      lastFix.current = { key: subjectKey, fix };
      void start(fix);
    },
    refresh,
  };
}
