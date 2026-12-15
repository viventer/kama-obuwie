"use client";

import type { ReactNode } from "react";
import type { AiProposalControls } from "@/modules/ai/hooks/useAiProposal";
import type { AiVersionView } from "@/server/ai/types";

export type AiProposalBarProps = {
  /** From `useAiProposal`. */
  proposal: AiProposalControls;
  /** The first action, e.g. "Zaproponuj tytuły". */
  label: string;
  /** Shown next to the action as "ok. 0,08 USD" (F5). From `estimateCost` on the server. */
  costUsd?: number;
  /**
   * The content of the feature for the shown version, with its accept button. `busy`: a new version is being made, so
   * the old one is greyed out and cannot be accepted.
   */
  children?: (version: AiVersionView, options: { busy: boolean }) => ReactNode;
};

/** The AI bar of a field (spec §4). It draws no proposal and no accept button of its own. */
export default function AiProposalBar(_props: AiProposalBarProps): ReactNode {
  throw new Error("not implemented");
}
