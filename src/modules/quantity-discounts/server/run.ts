import "server-only";

import { type Actor, authorize } from "@/server/auth/permissions";
import type { LastRun } from "../schemas";

/** Another run holds the lock. The route answers 500 without a report, so QStash delivers the message again. */
export class RunBusyError extends Error {
  constructor() {
    super("Another run of quantity discounts holds the lock");
    this.name = "RunBusyError";
  }
}

/** `skipped`: the night of a switched off automation. */
export type RunResult =
  | { skipped: true }
  | { skipped: false; lastRun: LastRun };

/**
 * Brings the discounts at Allegro to the planned state (spec §4). Throws `RunBusyError`, or after `lastRun` is saved an
 * `AppError` with the ready reason when a category failed.
 */
export async function runQuantityDiscounts(
  actor: Actor,
  _run: { runId?: string; trigger: "night" | "panel" },
): Promise<RunResult> {
  authorize(actor, "panel.access");
  throw new Error("not implemented");
}
