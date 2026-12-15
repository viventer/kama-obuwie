import "server-only";

import type { RequestProposalResult } from "@/server/ai/types";
import type { Actor } from "@/server/auth/permissions";
import type {
  AcceptDemoInput,
  GenerateDemoInput,
  SaveDemoNoteInput,
} from "../schemas";

/**
 * A QStash message of `POST /api/jobs/ai-proposals`, already checked by its signature. Throws only when the message
 * should come again; a message that does not fit is logged and dropped.
 */
export async function handleJob(_body: unknown): Promise<void> {
  throw new Error("not implemented");
}

// ---------- The test task. In production every function refuses with AppError NOT_FOUND. ----------

export async function generateDemo(
  _actor: Actor,
  _input: GenerateDemoInput,
): Promise<RequestProposalResult> {
  throw new Error("not implemented");
}

/**
 * Reads the version with `getProposalVersion` to work out `edited`, saves the text in the demo data of the person, then
 * calls `markProposalAccepted`.
 */
export async function acceptDemo(
  _actor: Actor,
  _input: AcceptDemoInput,
): Promise<void> {
  throw new Error("not implemented");
}

export async function saveDemoNote(
  _actor: Actor,
  _input: SaveDemoNoteInput,
): Promise<void> {
  throw new Error("not implemented");
}
