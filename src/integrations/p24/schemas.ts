import { z } from "zod";

/** Body of POST /transaction/register, only the fields we send. */
export interface RegisterTransactionRequest {
  merchantId: number;
  /** Shop ID, the same as the merchant ID. */
  posId: number;
  /** Our unique identifier of the payment, at most 100 characters. */
  sessionId: string;
  /** In grosz, e.g. 1.23 PLN = 123. */
  amount: number;
  currency: "PLN";
  description: string;
  email: string;
  country: "PL";
  language: "pl";
  /** Where the customer returns after paying. */
  urlReturn: string;
  /** Where P24 sends the notification. */
  urlStatus: string;
  waitForResult: boolean;
  /** sha384 of {"sessionId","merchantId","amount","currency","crc"}. */
  sign: string;
}

/** Body of PUT /transaction/verify. */
export interface VerifyTransactionRequest {
  merchantId: number;
  posId: number;
  sessionId: string;
  amount: number;
  currency: "PLN";
  /** Transaction number assigned by P24. */
  orderId: number;
  /** sha384 of {"sessionId","orderId","amount","currency","crc"}. */
  sign: string;
}

export const RegisterResponseSchema = z.object({
  data: z.object({ token: z.string().min(1) }),
});

export const VerifyResponseSchema = z.object({
  data: z.object({ status: z.string() }),
});

export const TransactionNotificationDataSchema = z.object({
  merchantId: z.number().int().describe("Merchant ID"),
  posId: z.number().int().describe("Shop ID (defaults to the merchant ID)"),
  sessionId: z
    .string()
    .min(1)
    .max(100)
    .describe("Unique identifier from the merchant's system"),
  amount: z
    .number()
    .int()
    .positive()
    .describe("Paid transaction amount in grosz, e.g. 1.23 PLN = 123"),
  originAmount: z
    .number()
    .int()
    .describe(
      "Transaction amount at token registration in grosz, e.g. 1.23 PLN = 123",
    ),
  currency: z.string().max(3).describe("ISO currency code, e.g. PLN"),
  orderId: z
    .number()
    .int()
    .positive()
    .describe("Transaction number assigned by P24"),
  methodId: z.number().int().describe("Payment method used by the customer"),
  statement: z.string().describe("Payment title"),
  sign: z
    .string()
    .min(1)
    .describe(
      'Checksum of the parameters: {"merchantId":int,"posId":int,"sessionId":"string","amount":int,"originAmount":int,"currency":"string","orderId":int,"methodId":int,"statement":"string","crc":"string"} computed with sha384',
    ),
});

// GET /transaction/by/sessionId/{sessionId}. Status: 0 - no payment, 1 - advance payment (not verified),
// 2 - payment made (verified), 3 - payment returned.
export const TransactionBySessionIdResponseSchema = z.object({
  data: z.object({
    orderId: z
      .number()
      .int()
      .positive()
      .describe("Transaction number assigned by P24"),
    sessionId: z.string(),
    status: z.number().int(),
    amount: z.number().int().describe("Amount in grosz"),
    currency: z.string(),
  }),
});

export type TransactionNotificationData = z.infer<
  typeof TransactionNotificationDataSchema
>;
