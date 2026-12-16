import "server-only";

import { type Actor, authorize } from "@/server/auth/permissions";
import type { BundlesView } from "../schemas";

/** The data of the page "Zestawy obuwia". Calls neither Allegro nor Firestore. */
export async function getBundlesView(actor: Actor): Promise<BundlesView> {
  authorize(actor, "panel.access");
  throw new Error("not implemented");
}
