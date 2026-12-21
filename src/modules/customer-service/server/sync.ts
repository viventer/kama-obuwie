import "server-only";

import type { Actor } from "@/server/auth/permissions";

/**
 * Owner: S1. One run (spec §3.1): reads what changed since the last success, saves the threads, asks for the missing
 * proposals and refreshes the indicator. Does nothing outside 7:00–21:00 Polish time.
 *
 * It must not import `service.ts` nor any function that sends something to a buyer (K3).
 */
export async function syncCustomerService(
  _actor: Actor,
): Promise<{ skipped: boolean; threads: number }> {
  throw new Error("not implemented");
}
