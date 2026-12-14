import "server-only";

import type { z } from "zod";
import type { Actor } from "@/server/auth/permissions";
import type {
  ActionSummary,
  BackgroundOperation,
  StartActionInput,
} from "./types";

/**
 * Starts an action: checks access, locks the items, saves the action, then sends one QStash message per item.
 * The same `id` again returns the existing action. An item active or waiting for a check in another action: AppError
 * CONFLICT with its name,
 * and nothing starts.
 */
export async function startBackgroundAction<S extends z.ZodType>(
  _actor: Actor,
  _operation: BackgroundOperation<S>,
  _input: StartActionInput<z.input<S>>,
): Promise<ActionSummary> {
  throw new Error("not implemented");
}

/** item key → action id, for the items of a type that wait, run, retry or wait for a check. For feature pages. */
export async function getActiveItems(
  _type: string,
): Promise<Record<string, string>> {
  throw new Error("not implemented");
}
