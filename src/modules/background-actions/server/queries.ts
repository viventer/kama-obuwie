import "server-only";

import type { Actor } from "@/server/auth/permissions";
import type {
  BackgroundActionsResponse,
  ItemSearchResult,
} from "@/server/background-actions/types";
import type { ActionsQuery } from "../schemas";

/** The body of `GET /api/background-actions`. */
export async function getBackgroundActions(
  _actor: Actor,
  _query: ActionsQuery,
): Promise<BackgroundActionsResponse> {
  throw new Error("not implemented");
}

/** Items of every action whose name, description, group or key contain the phrase. */
export async function searchActionItems(
  _actor: Actor,
  _query: string,
): Promise<ItemSearchResult[]> {
  throw new Error("not implemented");
}
