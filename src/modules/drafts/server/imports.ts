import "server-only";

import { type Actor, authorize } from "@/server/auth/permissions";
import type { ApproveImport, SaveImport } from "../action-schemas";
import type { ExistingModel } from "../importRules";
import type { ApproveImportResult } from "../types";
import { notImplemented } from "./notImplemented";

// The lock, `saveVerdict`, `lastSaveId` and the codes of refusals work as in `drafts.ts`.

/** An empty import. The browser then uploads photos to it and saves the groups. */
export async function createImport(actor: Actor): Promise<{ id: string }> {
  authorize(actor, "panel.access");
  return notImplemented("createImport");
}

/** Autosave of all cards. Refuses a photo of another import and a photo that is in two groups. */
export async function saveImport(
  actor: Actor,
  _input: SaveImport,
): Promise<{ revision: number }> {
  authorize(actor, "panel.access");
  return notImplemented("saveImport");
}

/**
 * Makes drafts of the chosen cards; the other ones stay in the import, and an import without cards is deleted. One
 * transaction per call: it reads the import, looks in `productDrafts` for the `modelKey` of each card and checks
 * `findImportProblems` again, so two people cannot make two drafts of one model without knowing (K6). Then it refuses
 * with INVALID, and the window asks for `findExistingModels` again.
 *
 * - no decision or "separate": a new draft, with `initialDescription` and the producer of the last model of the brand;
 * - join a draft: `joinColors`;
 * - join a product: a draft with `addsColorTo` and the data of the model (spec §3). The brand and the code keep the
 *   spelling of the model.
 *
 * Photos get `draftId` and keep `importId`. Every draft made or changed here gets `lastSaveId` = `saveId`, so a repeated
 * call, also when the import is gone already, finds them by it and gives the same answer.
 */
export async function approveImport(
  actor: Actor,
  _input: ApproveImport,
): Promise<ApproveImportResult> {
  authorize(actor, "panel.access");
  return notImplemented("approveImport");
}

/** Deletes the import, the photos that are in no draft and their files. Safe to repeat. */
export async function deleteImport(
  actor: Actor,
  _input: { importId: string },
): Promise<void> {
  authorize(actor, "panel.access");
  return notImplemented("deleteImport");
}

/**
 * Models with the same `modelKey` in `productDrafts`, `products` and `legacyProducts`. Reads only the brand, the code,
 * the colors and one photo of each. Gives the product and all drafts that add colors to it, also the ones that wait.
 * Drafts whose publication made an offer are left out: their product is there.
 */
export async function findExistingModels(
  actor: Actor,
  _input: { brand: string; manufacturerCode: string },
): Promise<ExistingModel[]> {
  authorize(actor, "panel.access");
  return notImplemented("findExistingModels");
}
