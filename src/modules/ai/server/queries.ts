import "server-only";

import type { AiProposalsResponse } from "@/server/ai/types";
import type { Actor } from "@/server/auth/permissions";
import type { DemoField } from "../schemas";

/**
 * The state of AI fields: for a page of a feature, and the body of `GET /api/ai/proposals`. One view for every key, in
 * the same order; a key without proposals is NONE.
 */
export async function getProposals(
  _actor: Actor,
  _subjectKeys: string[],
): Promise<AiProposalsResponse> {
  throw new Error("not implemented");
}

/** The field of the test page for this person. Only outside production. */
export async function getDemoField(_actor: Actor): Promise<DemoField> {
  throw new Error("not implemented");
}
