"use server";

import { refresh } from "next/cache";
import { OrderIdSchema } from "@/modules/orders/schemas";
import { createAction } from "@/server/action";
import {
  CreateAllegroShipmentInputSchema,
  CreateInpostShipmentInputSchema,
  RequestPickupInputSchema,
} from "./schemas";
import {
  createAllegroShipment,
  createInpostShipment,
  getLabelUrl,
  requestPickup,
} from "./server/service";

export const createInpostShipmentAction = createAction(
  "shipping.createInpostShipment",
  CreateInpostShipmentInputSchema,
  async (actor, input) => {
    const result = await createInpostShipment(actor, input);
    refresh();
    return result;
  },
);

export const createAllegroShipmentAction = createAction(
  "shipping.createAllegroShipment",
  CreateAllegroShipmentInputSchema,
  async (actor, input) => {
    const result = await createAllegroShipment(actor, input);
    refresh();
    return result;
  },
);

export const requestPickupAction = createAction(
  "shipping.requestPickup",
  RequestPickupInputSchema,
  async (actor, input) => {
    const result = await requestPickup(actor, input);
    refresh();
    return result;
  },
);

export const getLabelUrlAction = createAction(
  "shipping.getLabelUrl",
  OrderIdSchema,
  (actor, { orderId }) => getLabelUrl(actor, orderId),
);
