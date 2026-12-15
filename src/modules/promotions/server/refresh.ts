import "server-only";

import type { Actor } from "@/server/auth/permissions";

/** "Odśwież": marks the refresh as running and sends the job. Refuses with CONFLICT when one runs already. */
export async function startPromotionsRefresh(_actor: Actor): Promise<void> {
  throw new Error("not implemented");
}

/** The job of "Odśwież" and of the night: reads everything from Allegro and replaces the data only when complete. */
export async function refreshPromotions(_actor: Actor): Promise<void> {
  throw new Error("not implemented");
}
