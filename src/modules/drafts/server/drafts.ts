import "server-only";

import { type Actor, authorize } from "@/server/auth/permissions";
import type {
  PostponeColor,
  SaveDraftStage,
  SetStageDone,
} from "../action-schemas";
import type { SavedDraft } from "../types";
import { notImplemented } from "./notImplemented";

/*
 * Every write here: `requireLock`, then a transaction that compares `revision`, changes the draft with a function of
 * `transitions.ts`, raises `revision` and sets `updatedAt` and `updatedBy`.
 *
 * Refusals the card treats as final for this window have the code CONFLICT: somebody else edits the model, an older
 * revision ("Ten model zmieniono w innym oknie. Odśwież"), a publication that runs or has made an offer. All others
 * have INVALID or NOT_FOUND, because after CONFLICT the card stops saving.
 */

/** Autosave of one stage with `changeStage`. Refuses when the colors differ from those of the draft. */
export async function saveDraftStage(
  actor: Actor,
  _input: SaveDraftStage,
): Promise<SavedDraft> {
  authorize(actor, "panel.access");
  return notImplemented("saveDraftStage");
}

/** "Gotowe" and "Cofnij" with `markStage`. "Gotowe" is refused (INVALID) while `findStageProblems` finds anything. */
export async function setStageDone(
  actor: Actor,
  _input: SetStageDone,
): Promise<SavedDraft> {
  authorize(actor, "panel.access");
  return notImplemented("setStageDone");
}

/**
 * Puts a color aside into a draft of its own, with `waitsForDraft` (spec §3). Its photos get the new `draftId`. The new
 * draft inherits the sizing table, parameters and description, so `publishDraft` of the model refreshes them when it
 * changes `waitsForDraft` to `addsColorTo`. Refuses the last color. Returns the new draft too.
 */
export async function postponeColor(
  actor: Actor,
  _input: PostponeColor,
): Promise<{ draft: SavedDraft; newDraftId: string }> {
  authorize(actor, "panel.access");
  return notImplemented("postponeColor");
}

/**
 * Deletes the draft, its photos and their files. Refuses when a color put aside waits for it, when an offer of it
 * exists and while it is being published. Files go after the documents, so an interrupted call leaves only files.
 */
export async function deleteDraft(
  actor: Actor,
  _input: { draftId: string },
): Promise<void> {
  authorize(actor, "panel.access");
  return notImplemented("deleteDraft");
}
