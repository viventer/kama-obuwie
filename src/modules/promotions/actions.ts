"use server";

import { refresh } from "next/cache";
import { z } from "zod";
import { createAction } from "@/server/action";
import { DisableRenewalSchema, EnableHighlightsSchema } from "./schemas";
import {
  disableRenewal,
  enableHighlights,
  startPromotionsRefresh,
} from "./server/service";

// Does not refresh the page: nothing on it changes until the background action switches the first offer on.
export const enableHighlightsAction = createAction(
  "promotions.enableHighlights",
  EnableHighlightsSchema,
  (actor, input) => enableHighlights(actor, input),
);

export const disableRenewalAction = createAction(
  "promotions.disableRenewal",
  DisableRenewalSchema,
  async (actor, input) => {
    await disableRenewal(actor, input);
    refresh();
  },
);

/** Only starts the refresh. The page then shows `refresh.status: "running"` and reads itself again until it ends. */
export const refreshPromotionsAction = createAction(
  "promotions.refresh",
  z.void(),
  async (actor) => {
    await startPromotionsRefresh(actor);
    refresh();
  },
);
