import type { SaveBasis } from "./action-schemas";

/**
 * What to do with a save, decided in the transaction that writes the document:
 *
 * - "apply": the window has seen the newest content. The write raises `revision` and sets `lastSaveId` to `saveId`.
 * - "repeated": this very save is written already and its answer got lost. Answer with the current state. An operation
 *   with further steps (a publication, a correction of live offers) does the steps again, because they may be missing.
 * - "stale": somebody or another window changed the document. CONFLICT.
 */
export function saveVerdict(
  document: { revision: number; lastSaveId?: string },
  { revision, saveId, lostSaveIds }: SaveBasis,
): "apply" | "repeated" | "stale" {
  const { lastSaveId } = document;
  if (lastSaveId === saveId) return "repeated";
  const isOwn = lastSaveId !== undefined && lostSaveIds.includes(lastSaveId);
  return document.revision === revision || isOwn ? "apply" : "stale";
}
