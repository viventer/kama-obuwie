import "server-only";

import type { RequestProposalResult } from "@/server/ai/types";
import { type Actor, authorize } from "@/server/auth/permissions";
import { AppError } from "@/server/errors";
import type {
  AcceptDescriptionsInput,
  GenerateDescriptionInput,
} from "../descriptionProposal";

const notReady = () =>
  new AppError("INVALID", "Teksty z AI nie są jeszcze gotowe.");

/**
 * Asks for one text of the description. The input is built here from the saved draft, so the card saves first. With
 * `fix` the command and the request come from the saved version and not from the browser.
 */
export async function generateDescription(
  actor: Actor,
  _input: GenerateDescriptionInput,
): Promise<RequestProposalResult> {
  authorize(actor, "panel.access");
  throw notReady();
}

/**
 * Marks versions as accepted, after the card saved their texts. Writes no text. `edited`: the saved text differs from
 * the one of the version. Can be repeated. A section that is gone is skipped.
 */
export async function acceptDescriptions(
  actor: Actor,
  _input: AcceptDescriptionsInput,
): Promise<void> {
  authorize(actor, "panel.access");
  throw notReady();
}
