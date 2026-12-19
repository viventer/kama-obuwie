"use server";

import { refresh } from "next/cache";
import { z } from "zod";
import { createAction } from "@/server/action";
import {
  AutomationRunInputSchema,
  SetBundleAutomationSchema,
  StartCheckSchema,
  StartPublishSchema,
  UpdateProposalSchema,
} from "./schemas";
import {
  cancelAutomationRun,
  confirmAutomationRun,
  setBundleAutomation,
  startAutomationRun,
  startCheck,
  startPublish,
  updateProposal,
} from "./server/service";

export const startCheckAction = createAction(
  "bundles.startCheck",
  StartCheckSchema,
  async (actor, input) => {
    const action = await startCheck(actor, input);
    refresh();
    return action;
  },
);

export const updateProposalAction = createAction(
  "bundles.updateProposal",
  UpdateProposalSchema,
  async (actor, input) => {
    const proposal = await updateProposal(actor, input);
    refresh();
    return proposal;
  },
);

export const startPublishAction = createAction(
  "bundles.startPublish",
  StartPublishSchema,
  async (actor, input) => {
    const action = await startPublish(actor, input);
    refresh();
    return action;
  },
);

export const setBundleAutomationAction = createAction(
  "bundles.setAutomation",
  SetBundleAutomationSchema,
  async (actor, input) => {
    await setBundleAutomation(actor, input);
    refresh();
  },
);

/** Starts only the check and returns its run id. The page shows `ready` with the same id when it waits for a decision. */
export const startAutomationRunAction = createAction(
  "bundles.startAutomationRun",
  z.void(),
  async (actor) => {
    const run = await startAutomationRun(actor);
    refresh();
    return run;
  },
);

export const confirmAutomationRunAction = createAction(
  "bundles.confirmAutomationRun",
  AutomationRunInputSchema,
  async (actor, input) => {
    await confirmAutomationRun(actor, input);
    refresh();
  },
);

export const cancelAutomationRunAction = createAction(
  "bundles.cancelAutomationRun",
  AutomationRunInputSchema,
  async (actor, input) => {
    await cancelAutomationRun(actor, input);
    refresh();
  },
);
