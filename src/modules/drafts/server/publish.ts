import "server-only";

import type { SavedWithWarnings } from "@/modules/offers/action-schemas";
import { type Actor, authorize } from "@/server/auth/permissions";
import type { PublishDraft } from "../action-schemas";
import type { ProductDraftWithId } from "../schemas";
import type { DraftPublicationView, SavedDraft } from "../types";
import { notImplemented } from "./notImplemented";

/**
 * "Wystaw" and "Wznów publikację". Refuses with INVALID while `findPublishBlockers` finds anything, then step by step:
 * ids and SKU into `publication` → copies of the photos → `products` and `offers` through the services of catalog and
 * offers → `startModelPublication`. Every step can be repeated, so a second click continues where the first one
 * stopped (K35), also when `saveVerdict` says "repeated". A photo with `ai` gets `isAiCoCreated`, and its file is copied unchanged. An unaccepted AI proposal is
 * never read here: it is not in the draft (K20).
 */
export async function publishDraft(
  actor: Actor,
  _input: PublishDraft,
): Promise<SavedDraft & SavedWithWarnings> {
  authorize(actor, "panel.access");
  return notImplemented("publishDraft");
}

/**
 * `onFinished` of the publication: every offer exists, so the draft, its photos and their files go, after a check that
 * the copies exist. A color that waits for this draft gets `addsColorTo`. Safe to repeat, also without the draft. Called
 * by the registry of operations, because offers cannot import drafts. No `actor`: never from an action.
 */
export async function closeDraft(_input: { draftId: string }): Promise<void> {
  return notImplemented("closeDraft");
}

/** What the card and the list say about the publication. Null for a draft that was never published. */
export async function readPublication(
  draft: ProductDraftWithId,
): Promise<DraftPublicationView | null> {
  if (!draft.publication) return null;
  return notImplemented("readPublication");
}
