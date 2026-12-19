"use server";

import { refresh } from "next/cache";
import { z } from "zod";
import { OrderIdSchema } from "@/modules/orders/schemas";
import { createAction } from "@/server/action";
import type { Actor } from "@/server/auth/permissions";
import {
  ApproveReturnSchema,
  CreateReturnFormSchema,
  HoldReturnSchema,
  RecordTransferRefundSchema,
  RefundAllegroPaymentSchema,
  RejectReturnSchema,
  RetryStepSchema,
  ReturnIdSchema,
  type ReturnOperationResult,
  SettleRefundSchema,
} from "./schemas";
import { getAllegroReturns } from "./server/queries";
import {
  approveReturn,
  checkRefund,
  confirmStockChecked,
  confirmTransferRefund,
  createReturnForm,
  getRefundDocumentLink,
  getReturnDocumentLink,
  holdReturn,
  recordTransferRefund,
  refreshParcels,
  refundAllegroPayment,
  rejectReturn,
  retryRefund,
  retryStep,
  sendNewCode,
  settleRefund,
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

// Returns from the store (F8). Each one refreshes the page, so the open card shows the new state.

const createReturnAction = <S extends z.ZodType>(
  name: string,
  schema: S,
  run: (actor: Actor, input: z.output<S>) => Promise<ReturnOperationResult>,
) =>
  createAction(name, schema, async (actor, input) => {
    const result = await run(actor, input);
    refresh();
    return result;
  });

export const approveReturnAction = createReturnAction(
  "returns.approve",
  ApproveReturnSchema,
  approveReturn,
);

export const confirmTransferRefundAction = createReturnAction(
  "returns.confirmTransferRefund",
  ApproveReturnSchema,
  confirmTransferRefund,
);

export const holdReturnAction = createReturnAction(
  "returns.hold",
  HoldReturnSchema,
  holdReturn,
);

export const rejectReturnAction = createReturnAction(
  "returns.reject",
  RejectReturnSchema,
  rejectReturn,
);

export const sendNewCodeAction = createReturnAction(
  "returns.sendNewCode",
  ReturnIdSchema,
  sendNewCode,
);

export const checkRefundAction = createReturnAction(
  "returns.checkRefund",
  ReturnIdSchema,
  checkRefund,
);

export const settleRefundAction = createReturnAction(
  "returns.settleRefund",
  SettleRefundSchema,
  settleRefund,
);

export const retryRefundAction = createReturnAction(
  "returns.retryRefund",
  ReturnIdSchema,
  retryRefund,
);

export const retryStepAction = createReturnAction(
  "returns.retryStep",
  RetryStepSchema,
  retryStep,
);

export const confirmStockCheckedAction = createReturnAction(
  "returns.confirmStockChecked",
  ReturnIdSchema,
  confirmStockChecked,
);

export const getReturnDocumentLinkAction = createAction(
  "returns.getReturnDocumentLink",
  ReturnIdSchema,
  getReturnDocumentLink,
);

/** "Odśwież statusy" above the table. */
export const refreshParcelsAction = createAction(
  "returns.refreshParcels",
  z.object({}),
  async (actor) => {
    const result = await refreshParcels(actor);
    refresh();
    return result;
  },
);
