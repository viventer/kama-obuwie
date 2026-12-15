import "server-only";

import type { Actor } from "@/server/auth/permissions";
import type { ActionSummary } from "@/server/background-actions/types";
import type { DisableRenewalInput, EnableHighlightsInput } from "../schemas";

export { highlightOperation } from "./enable-highlight";
export { refreshPromotions, startPromotionsRefresh } from "./refresh";

/** Checks the offers again and starts the background action. Nothing is bought in this call. */
export async function enableHighlights(
  _actor: Actor,
  _input: EnableHighlightsInput,
): Promise<ActionSummary> {
  throw new Error("not implemented");
}

/**
 * Switches off only the renewal of a running highlight. Safe to repeat. For the warnings of the page
 * (`PromotionView.warnings.renewals`) about highlights of the panel, also those left as `intent`; a highlight from
 * outside the panel is refused. An item of a background action has its own button, `resolveWarning` of F9.
 */
export async function disableRenewal(
  _actor: Actor,
  _input: DisableRenewalInput,
): Promise<void> {
  throw new Error("not implemented");
}
