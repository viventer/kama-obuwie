import "server-only";

import type { Actor } from "@/server/auth/permissions";
import type { PromotionView } from "../schemas";

/** The last complete data with today's proposals. Without any data yet it returns `data: null`, it does not throw. */
export async function getPromotionView(_actor: Actor): Promise<PromotionView> {
  throw new Error("not implemented");
}
