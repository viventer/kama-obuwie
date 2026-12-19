import "server-only";

import type { Actor } from "@/server/auth/permissions";
import { AppError } from "@/server/errors";
import type { SaveBasis } from "../action-schemas";
import { saveVerdict } from "../revision";
import { ProductDraftSchema, type ProductDraftWithId } from "../schemas";
import type { SavedDraft } from "../types";
import { userIdOf } from "./lock";
import { drafts, toDocument } from "./store";

/** True when this very save is written already. Refuses a stale one. */
export function isRepeated(
  document: { revision: number; lastSaveId?: string },
  basis: SaveBasis,
  what: "model" | "import",
): boolean {
  const verdict = saveVerdict(document, basis);
  if (verdict === "stale")
    throw new AppError(
      "CONFLICT",
      `Ten ${what} zmieniono w innym oknie. Odśwież.`,
    );
  return verdict === "repeated";
}

/**
 * The fields of a write to a draft or an import. `saveId` is null for a write that is not a save of this document:
 * its own window then sees that somebody else changed it.
 */
export const written = (
  actor: Actor,
  { revision }: { revision: number },
  saveId: string | null,
) => ({
  revision: revision + 1,
  lastSaveId: saveId ?? undefined,
  updatedAt: new Date().toISOString(),
  updatedBy: userIdOf(actor),
});

export const setDraft = (
  transaction: FirebaseFirestore.Transaction,
  draft: ProductDraftWithId,
): void => {
  transaction.set(
    drafts().doc(draft.id),
    toDocument(ProductDraftSchema, draft),
  );
};

export const savedOf = ({
  revision,
  doneStages,
  colorsToCheck,
  descriptionBasis,
  responsibleProducer,
}: ProductDraftWithId): SavedDraft => ({
  revision,
  doneStages,
  colorsToCheck,
  descriptionBasis,
  responsibleProducer,
});
