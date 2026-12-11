import { z } from "zod";
import {
  FulfillmentStatusSchema,
  type Order,
  type OrderWithId,
} from "@/firebase/schemas/ordersSchemas";

/** The statuses set by hand in the panel. */
export const ChangeOrderStatusSchema = z.object({
  orderId: z.string().min(1),
  status: FulfillmentStatusSchema.extract([
    "PROCESSING",
    "READY_FOR_SHIPMENT",
    "SENT",
    "CANCELLED",
  ]),
});
export type ChangeOrderStatus = z.infer<typeof ChangeOrderStatusSchema>;

/** An order as it is read: orders from 2025 can lack these fields. `OrderSchema` is the shape of a write. */
export type StoredOrder = Omit<OrderWithId, "number" | "paymentType"> &
  Partial<Pick<Order, "number" | "paymentType">>;

export type ChangeOrderStatusResult = {
  /** Steps that failed after the status was saved. */
  warnings: ("email" | "allegro")[];
  /** What the panel needs to choose the next screen. */
  order: Pick<
    StoredOrder,
    | "id"
    | "salesChannel"
    | "allegroId"
    | "allegroPayment"
    | "refund"
    | "shipment"
  >;
};
