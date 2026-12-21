import "server-only";

import { isSyncTime } from "@/modules/customer-service/server/service";
import { startAllegroSync } from "@/modules/offers/server/service";
import { startPromotionsRefresh } from "@/modules/promotions/server/service";
import { startRun } from "@/modules/quantity-discounts/server/service";
import { type Actor, authorize } from "@/server/auth/permissions";
import { AUTOMATIC_TASKS } from "@/server/background-actions/system-tasks";
import type { SystemTask } from "@/server/background-actions/types";
import { AppError } from "@/server/errors";
import { getInternalBaseUrl } from "@/server/jobs/internalBaseUrl";
import { getQstashClient } from "@/server/jobs/qstash";
import { GMC_SYNC_KEY, getSyncJobState } from "@/server/jobs/syncJobState";

/** Starts the task again the way its schedule does: one QStash message to the route that runs it. */
async function publishToRoute(path: string, body: object): Promise<void> {
  try {
    await getQstashClient().publishJSON({
      url: `${getInternalBaseUrl()}${path}`,
      body,
      retries: 2,
      timeout: "14m",
    });
  } catch {
    throw new AppError("EXTERNAL", "Nie udało się uruchomić zadania.");
  }
}

/**
 * The automatic tasks that report failures to the background actions list. `getSystemTask` in `operations.ts`
 * looks them up here by key. Their keys and titles are in `AUTOMATIC_TASKS`, where the routes report from.
 */
export const systemTasks: SystemTask[] = [
  {
    ...AUTOMATIC_TASKS.allegroOffers,
    // Refuses with "Synchronizacja jest już w toku" itself.
    rerun: (actor: Actor) => startAllegroSync(actor),
  },
  {
    ...AUTOMATIC_TASKS.gmcAvailability,
    async rerun(actor: Actor) {
      authorize(actor, "panel.access");
      const { status } = await getSyncJobState(GMC_SYNC_KEY);
      if (status === "running" || status === "queued") {
        throw new AppError("CONFLICT", "Synchronizacja jest już w toku.");
      }
      await publishToRoute("/api/sync/gmc/availability", { batch: 0 });
    },
  },
  {
    ...AUTOMATIC_TASKS.allegroOrders,
    async rerun(actor: Actor) {
      authorize(actor, "panel.access");
      await publishToRoute("/api/sync/allegro-orders", {});
    },
  },
  {
    ...AUTOMATIC_TASKS.promotionsRefresh,
    // Takes the lock and refuses with "Dane są właśnie odświeżane" itself.
    rerun: (actor: Actor) => startPromotionsRefresh(actor),
  },
  {
    ...AUTOMATIC_TASKS.quantityDiscounts,
    // The same as "Uruchom teraz": takes the lock and refuses when a run works.
    rerun: (actor: Actor) => startRun(actor),
  },
  {
    ...AUTOMATIC_TASKS.customerService,
    async rerun(actor: Actor) {
      authorize(actor, "panel.access");
      // At night a run does nothing, so it would never clear the entry.
      if (!isSyncTime(new Date())) {
        throw new AppError(
          "CONFLICT",
          "Wiadomości z Allegro pobieramy od 7:00 do 21:00.",
        );
      }
      await publishToRoute("/api/jobs/customer-service-sync", {});
    },
  },
];
