import "server-only";

import { getAllegroCategoryPath } from "@/modules/catalog/server/queries";
import { type Actor, authorize } from "@/server/auth/permissions";
import { buildTable } from "../plan";
import type {
  QuantityDiscountsSettingsView,
  QuantityDiscountsTableView,
} from "../schemas";
import { reasonOf } from "./failures";
import { readState } from "./state";
import { isRunning, readSettings } from "./store";

/** Does not call Allegro. */
export async function getQuantityDiscountsSettings(
  actor: Actor,
): Promise<QuantityDiscountsSettingsView> {
  authorize(actor, "panel.access");
  // In this order: a run saves `lastRun` and then frees the lock, so "not running" never comes with an old result.
  const running = await isRunning();
  const { enabled, percentage, lastRun } = await readSettings();
  return { enabled, percentage, lastRun, running };
}

/** Reads Allegro every time. Do not call it while a run works. A failure of Allegro comes back as `error`. */
export async function getQuantityDiscountsTable(
  actor: Actor,
): Promise<QuantityDiscountsTableView> {
  authorize(actor, "panel.access");
  try {
    const { plans } = await readState();
    const names = await Promise.all(
      plans.map(
        async ({ categoryId }) =>
          [categoryId, await getAllegroCategoryPath(categoryId)] as const,
      ),
    );
    return buildTable(plans, new Map(names));
  } catch (error) {
    return {
      error: `${reasonOf(error, "Nie udało się odczytać ofert i rabatów")}.`,
    };
  }
}
