import "server-only";

import type { Actor } from "@/server/auth/permissions";
import type { RetryOutcome } from "@/server/background-actions/types";
import type {
  ActionInput,
  ConfirmItemInput,
  ItemInput,
  RetryItemsInput,
} from "../schemas";

/** Every function takes `actor` first and calls `authorize(actor, "panel.access")`. Everybody may act on every action. */

/** "Ponów", "Ponów poprawione (N)" and "Nie wykonało się, ponów". */
export async function retryItems(
  _actor: Actor,
  _input: RetryItemsInput,
): Promise<RetryOutcome> {
  throw new Error("not implemented");
}

/** "Ponów nieudane": transient errors only, never data errors or "needs check". */
export async function retryFailed(
  _actor: Actor,
  _input: ActionInput,
): Promise<RetryOutcome> {
  throw new Error("not implemented");
}

/** "Wykonało się". A number that does not fit is an AppError and the item stays as it was. */
export async function confirmItem(
  _actor: Actor,
  _input: ConfirmItemInput,
): Promise<void> {
  throw new Error("not implemented");
}

/** The feature's button of a "succeeded with a warning" item. */
export async function resolveWarning(
  _actor: Actor,
  _input: ItemInput,
): Promise<void> {
  throw new Error("not implemented");
}

/** "Zatrzymaj": skips the items that wait. Done and running ones stay. */
export async function stopAction(
  _actor: Actor,
  _input: ActionInput,
): Promise<void> {
  throw new Error("not implemented");
}

/** "Uruchom pominięte". */
export async function runSkipped(
  _actor: Actor,
  _input: ActionInput,
): Promise<RetryOutcome> {
  throw new Error("not implemented");
}

/** "Oznacz jako załatwione": changes no item. */
export async function markResolved(
  _actor: Actor,
  _input: ActionInput,
): Promise<void> {
  throw new Error("not implemented");
}

/**
 * A QStash message of `POST /api/jobs/background-actions`, already checked by its signature. Finds the operation in
 * the registry and runs the item or the watchdog. Throws only when the message should come again.
 */
export async function handleJob(_body: unknown): Promise<void> {
  throw new Error("not implemented");
}
