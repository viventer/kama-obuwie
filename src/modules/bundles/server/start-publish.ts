import "server-only";

import { type Actor, authorize } from "@/server/auth/permissions";
import type { ActionSummary } from "@/server/background-actions/types";
import type { StartPublishInput } from "../schemas";

/**
 * Starts `bundle-publish` with one item for every part that is not published yet. Refuses a proposal of another check,
 * in another version or with too few categories, and any publishing while a check works.
 */
export async function startPublish(
  actor: Actor,
  _input: StartPublishInput,
): Promise<ActionSummary> {
  authorize(actor, "panel.access");
  throw new Error("not implemented");
}
