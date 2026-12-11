"use server";

import { refresh } from "next/cache";
import { z } from "zod";
import { OrderIdSchema } from "@/modules/orders/schemas";
import { createAction } from "@/server/action";
import {
  CreateReturnFormSchema,
  RecordTransferRefundSchema,
  RefundAllegroPaymentSchema,
} from "./schemas";
import { getAllegroReturns } from "./server/queries";
import {
  createReturnForm,
  getRefundDocumentLink,
  recordTransferRefund,
  refundAllegroPayment,
} from "./server/service";

export const refundAllegroPaymentAction = createAction(
  "returns.refundAllegroPayment",
  RefundAllegroPaymentSchema,
  async (actor, input) => {
    const result = await refundAllegroPayment(actor, input);
    refresh();
    return result;
  },
);

export const recordTransferRefundAction = createAction(
  "returns.recordTransferRefund",
  RecordTransferRefundSchema,
  async (actor, input) => {
    const result = await recordTransferRefund(actor, input);
    refresh();
    return result;
  },
);

export const createReturnFormAction = createAction(
  "returns.createReturnForm",
  CreateReturnFormSchema,
  createReturnForm,
);

export const getRefundDocumentLinkAction = createAction(
  "returns.getRefundDocumentLink",
  OrderIdSchema,
  (actor, { orderId }) => getRefundDocumentLink(actor, orderId),
);

/** Asked before a label is created for an Allegro order. */
export const hasAllegroReturnAction = createAction(
  "returns.hasAllegroReturn",
  z.object({ allegroOrderId: z.string().min(1) }),
  async (actor, { allegroOrderId }) =>
    (await getAllegroReturns(actor, allegroOrderId)).length > 0,
);
