import "server-only";

import { type Actor, authorize } from "@/server/auth/permissions";
import type { ActionSummary } from "@/server/background-actions/types";
import type {
  Proposal,
  StartCheckInput,
  UpdateProposalInput,
} from "../schemas";

export { checkOperation } from "./check";
export { publishOperation } from "./publish";
export { startPublish } from "./start-publish";

/** Starts `bundle-check`. Refuses while another check works or anything is being published. */
export async function startCheck(
  actor: Actor,
  _input: StartCheckInput,
): Promise<ActionSummary> {
  authorize(actor, "panel.access");
  throw new Error("not implemented");
}

/**
 * Replaces the slots of a proposal and returns it with its new version. Refuses models that are not candidates of the
 * check, slots against spec §3.3, a version other than the current one, a proposal that is being published, and any change
 * while a check works, because the check would drop it.
 */
export async function updateProposal(
  actor: Actor,
  _input: UpdateProposalInput,
): Promise<Proposal> {
  authorize(actor, "panel.access");
  throw new Error("not implemented");
}
