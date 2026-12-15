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
  isGenerating,
  type LocalGeneration,
  newestVersion,
  type Refusal,
  snapshotOf,
} from "./proposalState";
import {
  lastReadId,
  type PollEntry,
  readNow,
  registerEntry,
  wake,
} from "./proposalsPoller";

export type UseAiProposalOptions = {
  subjectKey: string;
  /** From `getProposals` in the server component of the page. */
  initial: { proposal: AiProposalView; limits: AiLimits };
  /** The generate action of the feature, with its own input filled in. `fix` only for a correction. */
  generate(fix?: ProposalFix): Promise<ActionResult<RequestProposalResult>>;
};

export type AiProposalControls = {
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
  /** The last state read from the server, or `initial`. */
  server: { proposal: AiProposalView; limits: AiLimits };
  userSelected: number | null;
  generation: LocalGeneration | null;
  refusal: Refusal | null;
  pending: boolean;
};

/** `setTimeout` takes at most 2^31 − 1 ms (24.8 days), and a month is longer. */
const MAX_TIMEOUT_MS = 2_147_483_647;

/**
 * The state of one AI field. All fields of a page share one poll of `GET /api/ai/proposals`, every 2 s. It asks only for
 * the fields that generate, at most 50 keys in one request, and stops when none is left.
 */
export function useAiProposal({
  subjectKey,
  initial,
  generate,
}: UseAiProposalOptions): AiProposalControls {
  const run = useRunAction();
  const asking = useRef(false);
  const [state, setState] = useState<HookState>({
    server: initial,
    userSelected: null,
    generation: null,
    refusal: null,
    pending: false,
  });
  // One object for the whole life of the component: the poller keeps it and changes its fields.
  const [entry] = useState<PollEntry>(() => ({
    key: subjectKey,
    polling: false,
    readNow: false,
    staleUpTo: 0,
    receive: (proposal, limits) =>
      setState((previous) => ({
        ...previous,
        server: { proposal, limits },
        // What this page started is now in the answer. A new version is shown as soon as it arrives.
        generation: null,
        userSelected:
          newestVersion(proposal) === newestVersion(previous.server.proposal)
            ? previous.userSelected
            : null,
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
    entry.key = subjectKey;
    return registerEntry(entry);
  }, [entry, subjectKey]);

  useEffect(() => {
    entry.polling = generating;
    if (generating) wake();
  }, [entry, generating]);

  // A kept refusal ends at its `resetsAt`.
  const { refusal } = state;
  useEffect(() => {
    if (!refusal) return;
    const wait = Date.parse(refusal.resetsAt) - Date.now();
    const timeout = setTimeout(
      () =>
        setState((current) =>
          current.refusal !== refusal
            ? current
            : {
                ...current,
                // A month does not fit in one timeout: go on with a copy, which starts the effect again.
                refusal:
                  Date.now() >= Date.parse(refusal.resetsAt)
                    ? null
                    : { ...refusal },
              },
        ),
      Math.min(Math.max(wait, 0), MAX_TIMEOUT_MS),
    );
    return () => clearTimeout(timeout);
  }, [refusal]);

  async function start(fix?: ProposalFix) {
    // A second click before the action answers would ask for a second generation.
    if (asking.current) return;
    asking.current = true;
    entry.staleUpTo = lastReadId();
    setState((current) => ({ ...current, pending: true }));
    const result = await run(generate(fix));
    asking.current = false;
    entry.staleUpTo = lastReadId();
    if (!result) {
      // The answer may have been lost after the server started the generation: read how it is.
      setState((current) => ({ ...current, pending: false }));
      readNow(entry);
      return;
    }
    const proposal = result.data;
    setState((current) => ({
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

  return {
    ...snapshot,
    pending: state.pending,
    select: (n) => setState((current) => ({ ...current, userSelected: n })),
    generate: () => void start(),
    regenerate: () => void start(),
    fix: (instruction) => {
      if (snapshot.selected) {
        void start({ instruction, basedOn: snapshot.selected.n });
      }
    },
    refresh: () => {
      entry.staleUpTo = lastReadId();
      setState((current) => ({ ...current, refusal: null }));
      readNow(entry);
    },
  };
}
