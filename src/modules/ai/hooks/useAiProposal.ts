"use client";

import type { ActionResult } from "@/server/action";
import type { ProposalFix } from "@/server/ai/schemas";
import type {
  AiLimits,
  AiProposalState,
  AiProposalView,
  AiVersionView,
  RequestProposalResult,
} from "@/server/ai/types";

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
  /** A refusal (`status: "LIMIT"`) stays as LIMIT until its `resetsAt`, also when a later read says OK. */
  limits: AiLimits;
  /** A call of the generate action is on its way: the buttons are off. */
  pending: boolean;
  select(n: number): void;
  /** The first generation, and "Spróbuj ponownie" after an error. */
  generate(): void;
  /** "Popraw": corrects the version that is shown. */
  fix(instruction: string): void;
  regenerate(): void;
  /** Reads the state once. The feature calls it after its accept action. */
  refresh(): void;
};

/**
 * The state of one AI field. All fields of a page share one `GET /api/ai/proposals`, every 2 s and only while one of
 * them generates.
 */
export function useAiProposal(
  _options: UseAiProposalOptions,
): AiProposalControls {
  throw new Error("not implemented");
}
