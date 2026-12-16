import "server-only";

import { type Actor, authorize } from "@/server/auth/permissions";
import type { SaveFix } from "../action-schemas";
import type { SavedDraft } from "../types";
import { notImplemented } from "./notImplemented";

/**
 * "Zapisz poprawkę" after a failed publication (K34). Before the first offer it changes the draft and the documents.
 * After it only `field` may differ, and the change goes through the services that edit a published model: shared data
 * through the photos, description and parameters of the product and the sizing table, data of a color through
 * `editOffer`. There is no second way to change live offers.
 */
export async function saveFix(
  actor: Actor,
  _input: SaveFix,
): Promise<SavedDraft & { warnings: string[] }> {
  authorize(actor, "panel.access");
  return notImplemented("saveFix");
}
