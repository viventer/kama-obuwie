"use server";

import { refresh } from "next/cache";
import { createAction } from "@/server/action";
import { AppError } from "@/server/errors";
import { ChangeOrderStatusSchema, OrderIdSchema } from "./schemas";
import { getOrder, getRefundDocumentUrl } from "./server/queries";
import {
  changeOrderStatus,
  markInvoiceAdded,
  markMessageRead,
} from "./server/service";

export const changeOrderStatusAction = createAction(
  "orders.changeStatus",
  ChangeOrderStatusSchema,
  async (actor, input) => {
    const result = await changeOrderStatus(actor, input);
    refresh();
    return result;
  },
);

/** The current order, for a decision made on a click: the table row can be stale. */
export const getOrderAction = createAction(
  "orders.get",
  OrderIdSchema,
  async (actor, { orderId }) => {
    const order = await getOrder(actor, orderId);
    if (!order) throw new AppError("NOT_FOUND", "Zamówienie nie istnieje.");
    return order;
  },
);

export const getRefundDocumentUrlAction = createAction(
  "orders.getRefundDocumentUrl",
  OrderIdSchema,
  (actor, { orderId }) => getRefundDocumentUrl(actor, orderId),
);

export const markMessageReadAction = createAction(
  "orders.markMessageRead",
  OrderIdSchema,
  async (actor, { orderId }) => {
    await markMessageRead(actor, orderId);
    refresh();
  },
);

export const markInvoiceAddedAction = createAction(
  "orders.markInvoiceAdded",
  OrderIdSchema,
  async (actor, { orderId }) => {
    await markInvoiceAdded(actor, orderId);
    refresh();
  },
);
