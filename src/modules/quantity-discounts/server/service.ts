import "server-only";

import { type Actor, authorize } from "@/server/auth/permissions";
import type {
  SetAutomationInput,
  SetCategoryExcludedInput,
  SetPercentageInput,
  TakeOverInput,
} from "../schemas";

export { RunBusyError, runQuantityDiscounts } from "./run";

export async function setAutomation(
  actor: Actor,
  _input: SetAutomationInput,
): Promise<void> {
  authorize(actor, "panel.access");
  throw new Error("not implemented");
}

export async function setPercentage(
  actor: Actor,
  _input: SetPercentageInput,
): Promise<void> {
  authorize(actor, "panel.access");
  throw new Error("not implemented");
}

export async function setCategoryExcluded(
  actor: Actor,
  _input: SetCategoryExcludedInput,
): Promise<void> {
  authorize(actor, "panel.access");
  throw new Error("not implemented");
}

/**
 * Makes the manual discounts of the categories managed. Changes nothing at Allegro. Reads the discounts again and
 * returns only the categories that could still be taken over.
 */
export async function takeOver(
  actor: Actor,
  _input: TakeOverInput,
): Promise<{ categoryIds: string[] }> {
  authorize(actor, "panel.access");
  throw new Error("not implemented");
}

/** "Uruchom teraz" and "Ponów" in the background actions: takes the lock and sends the job to QStash. */
export async function startRun(actor: Actor): Promise<void> {
  authorize(actor, "panel.access");
  throw new Error("not implemented");
}
