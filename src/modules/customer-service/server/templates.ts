import "server-only";

import type { Actor } from "@/server/auth/permissions";
import type { ReplyTemplateWithId, SaveVariant, ThreadTab } from "../schemas";
import type { ReplyTemplateView } from "../types";

/** Owner: AI1. By id, all or only those of a tab. */
export async function readTemplates(
  _tab?: ThreadTab,
): Promise<ReplyTemplateWithId[]> {
  throw new Error("not implemented");
}

/** Owner: AI1. For "Szablony odpowiedzi": with the names of people and the statistics from `replyLog`. */
export async function getReplyTemplates(
  _actor: Actor,
): Promise<ReplyTemplateView[]> {
  throw new Error("not implemented");
}

/**
 * Owner: AI1. Saves one variant and starts its statistics again. AppError INVALID with the text of `variantTextProblem`
 * for a field that the tabs of the template do not have (K15), and for DATA in a variant without a rule.
 */
export async function saveVariant(
  _actor: Actor,
  _input: SaveVariant,
): Promise<void> {
  throw new Error("not implemented");
}
