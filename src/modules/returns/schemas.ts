import { z } from "zod";
import { RefundSchema } from "@/modules/orders/schemas";
import type { RefundMethod } from "./refund-method";

const returnStatusSchema = z.enum([
  "CREATED",
  "DISPATCHED",
  "IN_TRANSIT",
  "DELIVERED",
  "FINISHED",
  "FINISHED_APT",
  "REJECTED",
  "COMMISSION_REFUND_CLAIMED",
  "COMMISSION_REFUNDED",
  "WAREHOUSE_DELIVERED",
  "WAREHOUSE_VERIFICATION",
]);

const returnReasonTypeSchema = z.enum([
  "NONE",
  "MISTAKE",
  "TRANSPORT",
  "DAMAGED",
  "NOT_AS_DESCRIBED",
  "DONT_LIKE_IT",
  "OVERDUE_DELIVERY",
  "INCOMPLETE",
  "HIDDEN_FLAW",
  "OTHER_FLAW",
  "DIFFERENT",
  "COUNTERFEIT",
]);

const returnRejectionCodeSchema = z.enum([
  "REFUND_REJECTED",
  "NEW_ITEM_SENT",
  "ITEM_FIXED",
  "MISSING_PART_SENT",
]);

const priceSchema = z.object({
  amount: z.string(),
  currency: z.string(),
});

const customerReturnBuyerSchema = z.object({
  email: z.string(),
  login: z.string(),
});

const customerReturnItemReasonSchema = z.object({
  type: returnReasonTypeSchema,
  userComment: z.string().optional(),
});

const customerReturnRefundBankAccountAddressSchema = z.object({
  street: z.string(),
  city: z.string(),
  postCode: z.string(),
  countryCode: z.string(),
});

const customerReturnRefundBankAccountSchema = z.object({
  owner: z.string(),
  accountNumber: z.string(),
  iban: z.string(),
  swift: z.string(),
  address: customerReturnRefundBankAccountAddressSchema,
});

const customerReturnRefundSchema = z.object({
  bankAccount: customerReturnRefundBankAccountSchema.optional(),
});

const customerReturnItemSchema = z.object({
  offerId: z.string(),
  quantity: z.number().int(),
  name: z.string(),
  price: priceSchema,
  url: z.string().optional(),
  reason: customerReturnItemReasonSchema.optional(),
});

const customerReturnParcelSenderSchema = z.object({
  phoneNumber: z.string(),
});

const customerReturnReturnParcelSchema = z.object({
  createdAt: z.string(),
  waybill: z.string(),
  transportingWaybill: z.string().nullable(),
  carrierId: z.string(),
  transportingCarrierId: z.string().nullable(),
  sender: customerReturnParcelSenderSchema,
});

const customerReturnRejectionSchema = z.object({
  code: returnRejectionCodeSchema,
  reason: z.string(),
  createdAt: z.string(),
});

export const allegroReturnSchema = z.object({
  id: z.string(),
  createdAt: z.string(),
  referenceNumber: z.string(),
  orderId: z.string(),
  buyer: customerReturnBuyerSchema,
  items: z.array(customerReturnItemSchema),
  refund: customerReturnRefundSchema.optional(),
  parcels: z.array(customerReturnReturnParcelSchema).optional(),
  rejection: customerReturnRejectionSchema.optional(),
  marketplaceId: z.string(),
  status: returnStatusSchema,
});

const ReturnFormItemSchema = customerReturnItemSchema
  .pick({ name: true, quantity: true, price: true })
  .extend({
    price: priceSchema.extend({ amount: z.string().regex(/^\d+(\.\d+)?$/) }),
    reason: z.object({ type: z.string() }).nullish(),
  });

export const CreateReturnFormSchema = z.object({
  orderId: z.string().min(1),
  items: z.array(ReturnFormItemSchema).min(1),
});

/** `amount` is the refund for the whole line in PLN, e.g. "189.90". */
export const RefundAllegroPaymentSchema = z.object({
  orderId: z.string().min(1),
  reason: RefundSchema.shape.reason.unwrap(),
  sellerComment: z.string().max(250),
  lineItems: z
    .array(
      z.object({
        id: z.string().min(1),
        quantity: z.number().int().min(0),
        amount: z.string().regex(/^\d+(\.\d{1,2})?$/),
      }),
    )
    .min(1),
});

export const RecordTransferRefundSchema = z.object({
  orderId: z.string().min(1),
  items: z
    .array(
      z.object({ offerId: z.string(), quantity: z.number().int().positive() }),
    )
    .min(1),
});

export const returnFormDataSchema = z.object({
  sellerData: z.object({
    companyName: z.string(),
    nip: z.string(),
    street: z.string(),
    city: z.string(),
    zipCode: z.string(),
    country: z.string(),
  }),
  items: z.array(customerReturnItemSchema),
  totalValue: z.string(),
  orderDate: z.string(),
  buyerData: z.object({
    name: z.string().optional(),
    allegroLogin: z.string(),
    companyName: z.string().optional(),
    street: z.string(),
    city: z.string(),
    zipCode: z.string(),
    country: z.string(),
  }),
});

export type ReturnFormData = z.infer<typeof returnFormDataSchema>;
export type AllegroReturn = z.infer<typeof allegroReturnSchema>;
export type ReturnStatus = z.infer<typeof returnStatusSchema>;
export type ReturnReasonType = z.infer<typeof returnReasonTypeSchema>;
export type ReturnRejectionCode = z.infer<typeof returnRejectionCodeSchema>;
export type CustomerReturnRefund = z.infer<typeof customerReturnRefundSchema>;
export type CustomerReturnReturnParcel = z.infer<
  typeof customerReturnReturnParcelSchema
>;
export type CustomerBankAccountData = z.infer<
  typeof customerReturnRefundBankAccountSchema
>;
export type CustomerReturnRejection = z.infer<
  typeof customerReturnRejectionSchema
>;
export type ReturnFormItem = z.infer<typeof ReturnFormItemSchema>;
export type CreateReturnForm = z.infer<typeof CreateReturnFormSchema>;
export type RefundAllegroPayment = z.infer<typeof RefundAllegroPaymentSchema>;
export type RecordTransferRefund = z.infer<typeof RecordTransferRefundSchema>;

export type RefundResult = {
  /** Steps that failed after the refund was saved. */
  warnings: ("allegroStatus" | "stock" | "document")[];
  /** Signed link to the refund confirmation, null when it was not created. */
  documentUrl: string | null;
};

/** A return from Allegro with what the list needs from our order. `order` is null when the app does not have it. */
export type ReturnWithOrder = AllegroReturn & {
  order: {
    id: string;
    refundMethod: RefundMethod;
    offers: {
      allegroId: string | null;
      thumbnail: string;
      signature: string;
    }[];
  } | null;
};
