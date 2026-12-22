import "server-only";

import { logError } from "@/server/errors";
import { sanitizeReason } from "./errors";
import { clearTask, recordTaskFailure } from "./store";

/**
 * The automatic tasks that report to the list (spec §3.6). The routes report with these keys and titles, and the
 * registry of the module (`systemTasks`) offers "Ponów" for the same keys.
 */
export const AUTOMATIC_TASKS = {
  allegroOffers: {
    key: "allegro-offers",
    title: "Synchronizacja ofert z Allegro",
  },
  gmcAvailability: {
    key: "gmc-availability",
    title: "Dostępność w Google Merchant Center",
  },
  allegroOrders: {
    key: "allegro-orders",
    title: "Pobieranie zamówień z Allegro",
  },
  promotionsRefresh: {
    key: "promotions-refresh",
    title: "Dane do wyróżnień",
  },
  quantityDiscounts: {
    key: "quantity-discounts",
    title: "Rabaty ilościowe na Allegro",
  },
  customerService: {
    key: "customer-service-sync",
    title: "Pobieranie wiadomości z Allegro",
  },
} as const;

/**
 * A failed run of an automatic task (spec §3.6): one entry per `key`, its repeat count grows once per `runId`.
 * `attempts` is the QStash delivery number of the failed message, shown as "3 próby".
 * A failure of the report itself is only logged and never changes the result of the task.
 */
export async function reportTaskFailure(
  key: string,
  failure: { title: string; reason: string; runId: string; attempts: number },
): Promise<void> {
  try {
    await recordTaskFailure(
      key,
      { ...failure, reason: sanitizeReason(failure.reason) },
      Date.now(),
    );
  } catch (error) {
    logError("backgroundActions.reportTaskFailure", error, key);
  }
}

/** A whole successful run: removes the entry of the task. Like the failure report, it never throws. */
export async function reportTaskSuccess(key: string): Promise<void> {
  try {
    await clearTask(key);
  } catch (error) {
    logError("backgroundActions.reportTaskSuccess", error, key);
  }
}
