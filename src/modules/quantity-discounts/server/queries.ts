import "server-only";

import { type Actor, authorize } from "@/server/auth/permissions";
import type {
  QuantityDiscountsSettingsView,
  QuantityDiscountsTableView,
} from "../schemas";

/** Does not call Allegro. */
export async function getQuantityDiscountsSettings(
  actor: Actor,
): Promise<QuantityDiscountsSettingsView> {
  authorize(actor, "panel.access");
  throw new Error("not implemented");
}

/** Reads Allegro every time. Do not call it while a run works. A failure of Allegro comes back as `error`. */
export async function getQuantityDiscountsTable(
  actor: Actor,
): Promise<QuantityDiscountsTableView> {
  authorize(actor, "panel.access");
  throw new Error("not implemented");
}
