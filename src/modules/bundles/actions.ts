"use server";

import { refresh } from "next/cache";
import { createAction } from "@/server/action";
import {
  StartCheckSchema,
  StartPublishSchema,
  UpdateProposalSchema,
} from "./schemas";
import { startCheck, startPublish, updateProposal } from "./server/service";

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
