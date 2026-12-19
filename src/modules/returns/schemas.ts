import { z } from "zod";
import { RefundSchema } from "@/modules/orders/schemas";
import { isValidBankAccount, normalizeBankAccount } from "./bank-account";
import type { RefundMethod } from "./refund-method";
import {
  type ReturnProblem,
  ReturnProblemSchema,
  type StoreReturnStatus,
  StoreReturnStatusSchema,
} from "./status";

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

export type AllegroReturn = z.infer<typeof allegroReturnSchema>;
export type ReturnStatus = z.infer<typeof returnStatusSchema>;
export type CustomerBankAccountData = z.infer<
  typeof customerReturnRefundBankAccountSchema
>;
export type ReturnFormItem = z.infer<typeof ReturnFormItemSchema>;
export type CreateReturnForm = z.infer<typeof CreateReturnFormSchema>;
export type RefundAllegroPayment = z.infer<typeof RefundAllegroPaymentSchema>;
export type RecordTransferRefund = z.infer<typeof RecordTransferRefundSchema>;

export type RefundResult = {
  /** In Polish: what failed after the refund was saved. */
  warnings: string[];
  /** Signed link to the refund confirmation, null when it was not created. */
  documentUrl: string | null;
};

/** A return from Allegro with what the list needs from our order. `order` is null when the app does not have it. */
export type ReturnWithOrder = AllegroReturn & {
  order: {
    id: string;
    buyerName: string | null;
    refundMethod: RefundMethod;
    offers: {
      allegroId: string | null;
      size: string | null;
      thumbnail: string;
      signature: string;
    }[];
  } | null;
};

// --- Returns from the store (F8). Amounts are whole grosze, dates are UTC ISO strings. ---

export const CUSTOMER_REASON_LABELS = {
  TOO_SMALL: "Za małe",
  TOO_LARGE: "Za duże",
  NOT_AS_EXPECTED: "Wyglądają inaczej, niż się spodziewałem(-am)",
  DONT_LIKE_IT: "Nie podobają mi się",
  ORDERED_FOR_COMPARISON: "Zamówione do porównania",
  MISTAKE: "Zamówione przez pomyłkę",
  DIFFERENT: "Przyszły inne buty",
  DAMAGED: "Uszkodzone lub z wadą",
  OVERDUE_DELIVERY: "Dostawa trwała za długo",
  OTHER: "Inny powód",
  NONE: "Nie chcę podawać",
} as const;

export type CustomerReason = keyof typeof CUSTOMER_REASON_LABELS;

const CustomerReasonSchema = z.enum(
  Object.keys(CUSTOMER_REASON_LABELS) as [CustomerReason, ...CustomerReason[]],
);

export const REJECTION_REASON_LABELS = {
  NOT_OUR_SHOES: "To nie są nasze buty",
  EMPTY_PARCEL: "Pusta albo niekompletna paczka",
  DAMAGED_OR_WORN: "Buty uszkodzone lub noszone",
  OTHER_ORDER: "Zwrot zgłoszony do innego zamówienia",
  OTHER: "Inny powód",
} as const;

export type RejectionReason = keyof typeof REJECTION_REASON_LABELS;

const RejectionReasonSchema = z.enum(
  Object.keys(REJECTION_REASON_LABELS) as [
    RejectionReason,
    ...RejectionReason[],
  ],
);

/** Nothing to send back (spec §3.5), so the e-mail does not ask what to do with the parcel. */
export const asksAboutParcel = (reason: RejectionReason): boolean =>
  reason !== "EMPTY_PARCEL" && reason !== "OTHER_ORDER";

const grosze = z.number().int().nonnegative();
const isoDate = z.iso.datetime({ offset: true });
const quantity = z.number().int().min(1);

const StoreReturnItemSchema = z.object({
  /** `lineItems[].id` of the order. One entry per line. */
  lineItemId: z.string().min(1),
  quantity,
  reason: CustomerReasonSchema,
});

/** One code from InPost. A new code adds a parcel, the old one stays and is tracked too (spec §3.7). */
const ReturnParcelSchema = z.object({
  shipmentId: z.string().min(1),
  /** The 10-digit `dropOffCode`. */
  code: z.string().min(1),
  trackingNumber: z.string().min(1),
  /** The date InPost answered with, not the one we asked for. */
  expiresAt: isoDate,
  createdAt: isoDate,
  sentAt: isoDate.optional(),
  deliveredAt: isoDate.optional(),
});

const HistoryActorSchema = z.discriminatedUnion("kind", [
  z.object({ kind: z.literal("USER"), userId: z.string(), name: z.string() }),
  z.object({ kind: z.enum(["CUSTOMER", "SYSTEM"]) }),
]);

const HistoryEntrySchema = z.object({
  at: isoDate,
  by: HistoryActorSchema,
  status: StoreReturnStatusSchema,
  /** In Polish, for the panel. Never an account number. */
  text: z.string().min(1),
});

/** A line that came back. The employee can add one the customer did not declare. */
const ReturnedLineSchema = z.object({
  lineItemId: z.string().min(1),
  quantity,
  /** How many go back on stock, at most `quantity`. It does not change the amount. */
  restock: z.number().int().min(0),
});

/** One request to P24, saved before it is sent. P24 limits: requestId 45 characters, refundsUuid 35. */
const RefundAttemptSchema = z.object({
  requestId: z.string().min(1).max(45),
  refundsUuid: z.string().min(1).max(35),
  /** When it was last sent. Sending it again with the same ids moves this time. */
  startedAt: isoDate,
  /**
   * It decides whether a retry may use new ids, so it never says more than we know:
   * - SENT: accepted or without an answer, the result is not known yet,
   * - REJECTED: P24 refused it explicitly or lists it as rejected. Only now new ids are safe,
   * - UNCONFIRMED: P24 does not list it long after `startedAt`, or an employee said that no money came back. It may
   *   still arrive at P24, so a retry repeats the same `requestId`, which P24 takes once,
   * - DONE: the money was sent.
   */
  result: z.enum(["SENT", "REJECTED", "UNCONFIRMED", "DONE"]),
});

const StoreReturnRefundSchema = z.object({
  method: z.enum(["P24", "TRANSFER"]),
  /** What the customer gets. Lower than products + delivery when the employee changed it. */
  amount: grosze,
  products: grosze,
  delivery: grosze,
  /** Why the amount was changed. The customer sees it. */
  changeReason: z.string().optional(),
  lines: z.array(ReturnedLineSchema).min(1),
  status: z.enum(["PENDING", "UNKNOWN", "REFUSED", "DONE"]),
  /** Why P24 refused, in Polish. */
  refusal: z.string().optional(),
  /** Newest last. Empty for a transfer. */
  attempts: z.array(RefundAttemptSchema),
  /** `refundsUuid` of every attempt, to find the return of a P24 notification. */
  refundsUuids: z.array(z.string()),
  refundedAt: isoDate.optional(),
});

/** A document of the `returns` collection: returns from the store only, Allegro is read from its API. */
export const StoreReturnSchema = z.object({
  id: z.string().optional(),
  orderId: z.string().min(1),
  orderNumber: z.string().min(1),
  customer: z.object({
    email: z.email(),
    name: z.string().min(1),
    phoneNumber: z.string().nullable(),
  }),
  items: z.array(StoreReturnItemSchema).min(1),
  description: z.string().max(500).optional(),
  status: StoreReturnStatusSchema,
  problem: ReturnProblemSchema.nullable(),
  statusChangedAt: isoDate,
  createdAt: isoDate,
  history: z.array(HistoryEntrySchema).min(1),
  /** Newest last. Empty until InPost gives the first code. */
  inpost: z.array(ReturnParcelSchema),
  /**
   * Cash on delivery only. Deleted 30 days after the refund, the rejection or the expiry (`runReturnsJob`). Never in
   * logs, history or e-mails.
   */
  bankAccount: z
    .object({
      number: z.string().refine(isValidBankAccount),
      owner: z.string().min(1),
    })
    .optional(),
  hold: z.object({ text: z.string().min(1), at: isoDate }).optional(),
  rejection: z
    .object({
      reason: RejectionReasonSchema,
      message: z.string().min(1),
      at: isoDate,
    })
    .optional(),
  refund: StoreReturnRefundSchema.optional(),
  /** Set in the transaction that approves the return, before the stock changes. A retry of the stock moves it. */
  stockRestoreStartedAt: isoDate.optional(),
  /** Lines whose pairs are back on our stock. They are never restored again. */
  stockRestoredLineIds: z.array(z.string()).optional(),
  /** Lines whose pairs are certainly not back. Only these can be repeated. */
  stockFailedLineIds: z.array(z.string()).optional(),
  /** Every line with `restock` is in `stockRestoredLineIds`, or an employee checked the stock by hand. */
  stockRestoredAt: isoDate.optional(),
  refundDocument: z.object({ filePath: z.string().min(1) }).optional(),
  refundEmailSentAt: isoDate.optional(),
});

export type StoreReturn = z.infer<typeof StoreReturnSchema>;
export type StoredStoreReturn = StoreReturn & { id: string };
export type ReturnParcel = z.infer<typeof ReturnParcelSchema>;
export type ReturnedLine = z.infer<typeof ReturnedLineSchema>;
export type HistoryActor = z.infer<typeof HistoryActorSchema>;
export type HistoryEntry = z.infer<typeof HistoryEntrySchema>;

// Inputs of the store guest.

/** Case, spaces and dashes do not matter: "k7m-px24" is K7MPX24. */
const OrderNumberSchema = z
  .string()
  .max(20)
  .transform((value) => value.toUpperCase().replace(/[^A-Z0-9]/g, ""))
  .pipe(z.string().length(7));

const CustomerEmailSchema = z
  .string()
  .max(254)
  .transform((value) => value.trim().toLowerCase())
  .pipe(z.email());

export const OpenOrderSchema = z.object({
  orderNumber: OrderNumberSchema,
  email: CustomerEmailSchema,
});

export const RequestLinkSchema = z.object({ email: CustomerEmailSchema });

export const OpenLinkSchema = z.object({ token: z.string().min(20).max(200) });

export const SubmitReturnSchema = z.object({
  orderId: z.string().min(1).max(128),
  items: z
    .array(StoreReturnItemSchema)
    .min(1)
    .max(100)
    .refine(
      (items) =>
        new Set(items.map(({ lineItemId }) => lineItemId)).size ===
        items.length,
    ),
  description: z.string().trim().max(500).optional(),
  /** Required for cash on delivery and refused for other orders. The service checks it. */
  bankAccount: z
    .object({
      number: z
        .string()
        .max(60)
        .transform(normalizeBankAccount)
        .refine(isValidBankAccount),
      owner: z.string().trim().min(3).max(100),
    })
    .optional(),
});

// Inputs of the panel.

export const ReturnIdSchema = z.object({ returnId: z.string().min(1) });

/**
 * "Mam tę paczkę u siebie": has to be true while InPost has not reported the parcel as delivered, so in CREATED, SENT,
 * EXPIRED and NEEDS_CHECK with NO_CODE.
 */
const parcelAtHand = z.boolean();

export const ApproveReturnSchema = ReturnIdSchema.extend({
  parcelAtHand,
  lines: z
    .array(
      ReturnedLineSchema.refine(({ quantity, restock }) => restock <= quantity),
    )
    .min(1)
    .refine(
      (lines) =>
        new Set(lines.map(({ lineItemId }) => lineItemId)).size ===
        lines.length,
    ),
  /** The amount shown on the button, in grosze. */
  amount: z.number().int().positive(),
  /** Required when `amount` is not the suggested one. The service compares them. */
  changeReason: z.string().trim().min(3).max(200).optional(),
});

export const HoldReturnSchema = ReturnIdSchema.extend({
  parcelAtHand,
  text: z.string().trim().min(3).max(300),
});

export const RejectReturnSchema = ReturnIdSchema.extend({
  parcelAtHand,
  reason: RejectionReasonSchema,
  message: z.string().trim().min(3).max(300),
});

export const SettleRefundSchema = ReturnIdSchema.extend({
  /** What the employee saw in the P24 panel. */
  refunded: z.boolean(),
});

export const RetryStepSchema = ReturnIdSchema.extend({
  step: z.enum(["STOCK", "DOCUMENT", "EMAIL"]),
});

export type OpenOrder = z.infer<typeof OpenOrderSchema>;
export type RequestLink = z.infer<typeof RequestLinkSchema>;
export type OpenLink = z.infer<typeof OpenLinkSchema>;
export type SubmitReturn = z.infer<typeof SubmitReturnSchema>;
export type ApproveReturn = z.infer<typeof ApproveReturnSchema>;
export type HoldReturn = z.infer<typeof HoldReturnSchema>;
export type RejectReturn = z.infer<typeof RejectReturnSchema>;
export type SettleRefund = z.infer<typeof SettleRefundSchema>;
export type RetryStep = z.infer<typeof RetryStepSchema>;

/** The result of every panel operation on a store return. The card reads the rest again. */
export type ReturnOperationResult = {
  status: StoreReturnStatus;
  /** In Polish: what failed after the change was saved. */
  warnings: string[];
};

// What the screens read.

/** What the customer sees about shoes that were already reported. */
export type ReportedState =
  | "CODE"
  | "NO_CODE"
  | "EXPIRED"
  | "IN_PROGRESS"
  | "REFUNDED"
  | "REJECTED";

export type CustomerReportedItem = {
  returnId: string;
  quantity: number;
  state: ReportedState;
  /** The day of the report, of the refund or of the rejection. */
  date: string;
  /** Only for CODE and EXPIRED. */
  codeExpiresAt: string | null;
};

/** Why nothing from the order can be returned, or null when something can. */
export type OrderRefusal =
  | "NOT_SENT"
  | "CANCELLED"
  | "TOO_LATE"
  | "ALL_REPORTED";

/** An order in the customer's form. It holds no address, phone or note: only what the screens show. */
export type CustomerOrder = {
  id: string;
  number: string;
  /** Proposed as the account owner. */
  customerName: string;
  email: string;
  /** Null when only the send date is known. */
  deliveredAt: string | null;
  /** The last day of the 30 days from the page, null before sending. */
  returnUntil: string | null;
  cashOnDelivery: boolean;
  /** Paid for delivery, in grosze. */
  delivery: number;
  refusal: OrderRefusal | null;
  items: {
    lineItemId: string;
    name: string;
    size: string | null;
    thumbnail: string;
    /** Of one pair, in grosze. */
    price: number;
    ordered: number;
    /** How many can still be reported. */
    available: number;
    /** How many the shop has already paid back. The refund suggestion needs it. */
    refunded: number;
    reported: CustomerReportedItem[];
  }[];
};

/** The screen after submitting, also opened with "Pokaż kod". */
export type CustomerReturn = {
  id: string;
  orderNumber: string;
  email: string;
  /** The page can be opened again at any time, so it has to show what happened to the return since. */
  state: ReportedState;
  /** Only for CODE. */
  code: string | null;
  /** Only for CODE and EXPIRED. */
  codeExpiresAt: string | null;
  items: {
    name: string;
    size: string | null;
    quantity: number;
    /** Of the whole line, in grosze. */
    value: number;
  }[];
  products: number;
  delivery: number;
};

/**
 * A reason the row is in "Do zrobienia", also for a finished return with a missing step. STOCK can be repeated,
 * STOCK_CHECK has to be compared with the offer by hand.
 */
export type ReturnRowProblem =
  | ReturnProblem
  | "STOCK"
  | "STOCK_CHECK"
  | "DOCUMENT"
  | "EMAIL";

type ReturnRowBase = {
  id: string;
  /** Our order number, or the Allegro reference number. */
  number: string;
  customer: {
    name: string | null;
    email: string;
    login: string | null;
    phoneNumber: string | null;
  };
  items: {
    name: string;
    size: string | null;
    thumbnail: string | null;
    quantity: number;
    /** In Polish. */
    reason: string | null;
  }[];
  /** In grosze: the refund, or its suggestion. */
  amount: number;
  payment: "P24" | "COD" | "ALLEGRO";
  status: StoreReturnStatus;
  problem: ReturnRowProblem | null;
  /** Extra text under the status, in Polish. */
  detail: string | null;
  /** Of every parcel, newest last, for the search: the customer may use an older code. */
  codes: string[];
  createdAt: string;
  sentAt: string | null;
  deliveredAt: string | null;
  /** When the return got its status, as far as we know. */
  statusChangedAt: string;
};

/** One row of the panel table, for both sources. */
export type ReturnRow =
  | (ReturnRowBase & { source: "SHOP" })
  | (ReturnRowBase & { source: "ALLEGRO"; allegroReturn: ReturnWithOrder });

export type ReturnsList = {
  /** Newest first. */
  rows: ReturnRow[];
  /** Allegro did not answer: only store returns are in `rows`. */
  allegroFailed: boolean;
  /** The last refresh of parcel statuses. */
  refreshedAt: string | null;
};

/** Everything the panel card shows. Amounts are suggested by `suggestRefund` from `lines` and `order.delivery`. */
export type ReturnCard = {
  return: StoredStoreReturn;
  order: {
    id: string;
    payment: "P24" | "COD";
    delivery: number;
    /** Most that can still be paid back for this order. */
    maxRefund: number;
    deliveredAt: string | null;
    sentAt: string | null;
  };
  /** Days between the 30-day deadline and the report. 0 when it was in time. */
  daysLate: number;
  /** Every line of the order, also the ones the customer did not declare. */
  lines: {
    lineItemId: string;
    /** Null for an accessory. */
    offerId: string | null;
    name: string;
    size: string | null;
    thumbnail: string;
    /** Of one pair, in grosze. */
    price: number;
    ordered: number;
    declared: number;
    reason: CustomerReason | null;
    /** Already paid back in other returns of this order. */
    refunded: number;
    refundedAt: string | null;
  }[];
};
