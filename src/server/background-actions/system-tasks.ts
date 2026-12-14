import "server-only";

import { logError } from "@/server/errors";
import { clearTask, recordTaskFailure } from "./store";

const MAX_REASON_LENGTH = 300;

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
} as const;

/**
 * The reason comes from an error of a service, so it may name a customer or carry a token (Allegro quotes the refresh
 * token in an OAuth error). Spec §5.3: no personal data in Redis, at most 300 characters.
 */
function cleanReason(reason: string): string {
  const text = reason
    .replace(/[^\s@]+@[^\s@]+\.[^\s@]+/g, "[e-mail]")
    .replace(/\+?\d(?:[\s-]?\d){8,}/g, "[numer]")
    .replace(/[A-Za-z0-9_.-]{32,}/g, "[…]")
    .replace(/\s+/g, " ")
    .trim();
  return text.length > MAX_REASON_LENGTH
    ? `${text.slice(0, MAX_REASON_LENGTH - 1)}…`
    : text;
}

/**
 * A failed run of an automatic task (spec §3.6): one entry per `key`, its repeat count grows once per `runId`.
 * A failure of the report itself is only logged and never changes the result of the task.
 */
export async function reportTaskFailure(
  key: string,
  failure: { title: string; reason: string; runId: string },
): Promise<void> {
  try {
    await recordTaskFailure(
      key,
      { ...failure, reason: cleanReason(failure.reason) },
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
