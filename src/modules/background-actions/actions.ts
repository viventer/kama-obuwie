"use server";

import { createAction } from "@/server/action";
import {
  ActionInputSchema,
  ConfirmItemSchema,
  ItemInputSchema,
  RetryItemsSchema,
  SearchItemsSchema,
} from "./schemas";
import { searchActionItems } from "./server/queries";
import * as service from "./server/service";

// The panel reads the state by polling GET /api/background-actions, so the actions do not refresh the page.

export const retryItems = createAction(
  "backgroundActions.retryItems",
  RetryItemsSchema,
  (actor, input) => service.retryItems(actor, input),
);

export const retryFailed = createAction(
  "backgroundActions.retryFailed",
  ActionInputSchema,
  (actor, input) => service.retryFailed(actor, input),
);

export const confirmItem = createAction(
  "backgroundActions.confirmItem",
  ConfirmItemSchema,
  (actor, input) => service.confirmItem(actor, input),
);

export const resolveWarning = createAction(
  "backgroundActions.resolveWarning",
  ItemInputSchema,
  (actor, input) => service.resolveWarning(actor, input),
);

export const stopAction = createAction(
  "backgroundActions.stop",
  ActionInputSchema,
  (actor, input) => service.stopAction(actor, input),
);

export const runSkipped = createAction(
  "backgroundActions.runSkipped",
  ActionInputSchema,
  (actor, input) => service.runSkipped(actor, input),
);

export const markResolved = createAction(
  "backgroundActions.markResolved",
  ActionInputSchema,
  (actor, input) => service.markResolved(actor, input),
);

/** Items of every action that match a phrase: order number, signature, model name. */
export const searchItems = createAction(
  "backgroundActions.searchItems",
  SearchItemsSchema,
  (actor, { query }) => searchActionItems(actor, query),
);
