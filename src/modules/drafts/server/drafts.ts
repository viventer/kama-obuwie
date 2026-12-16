import "server-only";

import { type Actor, authorize } from "@/server/auth/permissions";
import type {
  ChangeIdentity,
  PostponeColor,
  SaveDraftStage,
  SetStageDone,
} from "../action-schemas";
import type { SavedDraft } from "../types";
import { notImplemented } from "./notImplemented";

/*
 * Every write here: `requireLock` with the window, then a transaction that asks `saveVerdict`, changes the draft with a
 * function of `transitions.ts`, raises `revision` and sets `lastSaveId`, `updatedAt` and `updatedBy`. A write to
 * another draft (a color that joins it, the end of waiting) removes its `lastSaveId` or sets the one of this operation:
 * otherwise a window with that draft would take the change for its own.
 *
 * Refusals the card treats as final for this window have the code CONFLICT: somebody else edits the model, a "stale"
 * save ("Ten model zmieniono w innym oknie. Odśwież"), every `publicationState` (`PUBLICATION_REFUSALS`). All others
 * have INVALID or NOT_FOUND, because after CONFLICT the card stops saving.
 */

/**
 * Autosave of one stage with `changeStage`. Refuses when the colors differ from those of the draft. The sizing table and
 * the parameters for the context are the ones of the change, not of the saved draft.
 */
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
 * changes `waitsForDraft` to `addsColorTo`. Refuses the last color. A color put aside from a draft that itself adds to a
 * model gets the same `addsColorTo` or `waitsForDraft`, so waiting is never a chain. The id of the new draft is `saveId`:
 * a repeated call answers the same.
 */
export async function postponeColor(
  actor: Actor,
  _input: PostponeColor,
): Promise<SavedDraft & { newDraftId: string }> {
  authorize(actor, "panel.access");
  return notImplemented("postponeColor");
}

/**
 * "Zmień" next to the name of the model: the brand, the code and the colors, until the first "Wystaw". Refuses with
 * INVALID when `identityScope` does not allow it, `findIdentityProblems` finds anything or the ids of the colors differ
 * from those of the draft. Reads the models with the new key in the transaction, as `approveImport` does (K6).
 *
 * Sets `modelKey`. Drafts that wait for this one get the same brand, code and `modelKey` in the same transaction. A
 * title has the brand and the color in it, so when any of them changes the stage Tytuł loses "Gotowe".
 */
export async function changeIdentity(
  actor: Actor,
  _input: ChangeIdentity,
): Promise<SavedDraft> {
  authorize(actor, "panel.access");
  return notImplemented("changeIdentity");
}

/**
 * Deletes the draft, its photos and their files. Refuses when a color put aside waits for it and with any
 * `publicationState`. Files go after the documents, so an interrupted call leaves only files.
 */
export async function deleteDraft(
  actor: Actor,
  _input: { draftId: string },
): Promise<void> {
  authorize(actor, "panel.access");
  return notImplemented("deleteDraft");
}
