"use server";

import { refresh } from "next/cache";
import { z } from "zod";
import { createAction } from "@/server/action";
import {
  SetAutomationSchema,
  SetCategoryExcludedSchema,
  SetPercentageSchema,
  TakeOverSchema,
} from "./schemas";
import {
  setAutomation,
  setCategoryExcluded,
  setPercentage,
  startRun,
  takeOver,
} from "./server/service";

export const setAutomationAction = createAction(
  "quantityDiscounts.setAutomation",
  SetAutomationSchema,
  async (actor, input) => {
    await setAutomation(actor, input);
    refresh();
  },
);

export const setPercentageAction = createAction(
  "quantityDiscounts.setPercentage",
  SetPercentageSchema,
  async (actor, input) => {
    await setPercentage(actor, input);
    refresh();
  },
);

export const setCategoryExcludedAction = createAction(
  "quantityDiscounts.setCategoryExcluded",
  SetCategoryExcludedSchema,
  async (actor, input) => {
    await setCategoryExcluded(actor, input);
    refresh();
  },
);

/** Returns the categories that were taken over: a discount changed at Allegro in the meantime is left out. */
export const takeOverAction = createAction(
  "quantityDiscounts.takeOver",
  TakeOverSchema,
  async (actor, input) => {
    const result = await takeOver(actor, input);
    refresh();
    return result;
  },
);

/** Only starts the run. The page then shows `running` and reads itself again until it ends. */
export const startRunAction = createAction(
  "quantityDiscounts.startRun",
  z.void(),
  async (actor) => {
    await startRun(actor);
    refresh();
  },
);
