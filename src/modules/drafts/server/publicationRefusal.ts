import "server-only";

import { AppError } from "@/server/errors";
import { PUBLICATION_REFUSALS, publicationState } from "../publicationState";
import type { ProductDraftWithId } from "../schemas";
import { readPublication } from "./publicationView";

/**
 * Refuses when the draft is being published, has an offer or may have one. CONFLICT is for the window of this draft,
 * which then stops saving. An operation of another window, e.g. an import that joins the draft, asks for INVALID.
 */
export async function requireNotPublished(
  draft: ProductDraftWithId,
  code: "CONFLICT" | "INVALID" = "CONFLICT",
): Promise<void> {
  const state = publicationState(await readPublication(draft));
  if (state) throw new AppError(code, PUBLICATION_REFUSALS[state]);
}
