import "server-only";

import type { ProposalFix } from "@/server/ai/schemas";
import type { RequestProposalResult } from "@/server/ai/types";
import type { Actor } from "@/server/auth/permissions";
import { notImplemented } from "./notImplemented";

/**
 * Starts one generation for the stage Parametry. The browser sends only ids and the correction: everything the model
 * gets is read here, after `requireLock`. Refused (INVALID) without a category, for a draft that inherits its
 * parameters, without photos and when no field is empty; and, like a save, when the model is published.
 */
export async function generateParameters(
  _actor: Actor,
  _input: { draftId: string; fix?: ProposalFix },
): Promise<RequestProposalResult> {
  return notImplemented("generateParameters");
}

/**
 * After a save: marks version `n` as accepted when nothing in it waits any more (`finishedVersion`), else does nothing.
 * Writes nothing to the draft. Safe to repeat.
 */
export async function acceptParametersProposal(
  _actor: Actor,
  _input: { draftId: string; n: number },
): Promise<void> {
  return notImplemented("acceptParametersProposal");
}
