import { z } from "zod";

const SignParamsForRegistrationSchema = z.object({
  sessionId: z.string(),
  merchantId: z.number().int(),
  amount: z.number().int(),
  currency: z.string(),
  crc: z.string(),
});

const SignParamsForVerificationSchema = z.object({
  sessionId: z.string(),
  orderId: z.number().int(),
  amount: z.number().int(),
  currency: z.string(),
  crc: z.string(),
});

export { SignParamsForRegistrationSchema, SignParamsForVerificationSchema };

const CartParametersSchema = z.object({
  sellerId: z.string().describe("Shop ID on the partner side"),
  sellerCategory: z.string().describe("Shop category"),
  name: z
    .string()
    .optional()
    .describe("Product name. Required for the PayPal payment method"),
  description: z
    .string()
    .optional()
    .describe("Product description. Required for the PayPal payment method"),
  quantity: z
    .number()
    .int()
    .optional()
    .describe("Product quantity. Required for the PayPal payment method"),
  price: z
    .number()
    .int()
    .optional()
    .describe("Product price. Required for the PayPal payment method"),
  number: z
    .string()
    .optional()
    .describe("Product number. Required for the PayPal payment method"),
});

const ShippingSchema = z.object({
  type: z
    .enum(["0", "1", "2", "3"])
    .or(z.number().int().min(0).max(3))
    .describe(
      "Delivery type: 0 - courier, 1 - delivery to a point, 2 - parcel locker, 3 - parcel in a shop",
    ),
  address: z.string().describe("Delivery address: street and number"),
  zip: z.string().describe("Postal code"),
  city: z.string().describe("Delivery address city"),
  country: z.string().describe("Delivery address country"),
});

// PSU (Payment Service User) schema
const PSUSchema = z.object({
  IP: z.string().optional().describe("IPv4 or IPv6"),
  userAgent: z
    .string()
    .max(255)
    .optional()
    .describe(
      "userAgent is a string identifying the browser and the operating system",
    ),
});

const AdditionalSchema = z.object({
  shipping: ShippingSchema.optional(),
});

export const RegisterTransactionDataSchema = z.object({
  merchantId: z.number().int().describe("Shop ID"),
  posId: z.number().int().describe("Shop ID (defaults to the merchant ID)"),
  sessionId: z
    .string()
    .max(100)
    .describe("Unique identifier from the merchant's system"),
  amount: z
    .number()
    .int()
    .describe("Transaction amount in grosz, e.g. 1.23 PLN = 123"),
  currency: z.string().max(3).describe("ISO currency code, e.g. PLN"),
  description: z.string().max(1024).describe("Transaction description"),
  email: z.string().max(50).describe("Customer e-mail"),
  client: z.string().max(40).optional().describe("Customer full name"),
  address: z.string().max(80).optional().describe("Customer address"),
  zip: z.string().max(10).optional().describe("Customer postal code"),
  city: z.string().max(50).optional().describe("Customer city"),
  country: z
    .string()
    .max(2)
    .default("PL")
    .describe("ISO country codes, e.g. PL, DE"),
  phone: z
    .string()
    .max(12)
    .optional()
    .describe("Customer phone in the format 481321132123"),
  language: z
    .string()
    .max(2)
    .default("pl")
    .describe(
      "One of the following ISO 639-1 language codes: bg, cs, de, en, es, fr, hr, hu, it, nl, pl, pt, se, sk, ro",
    ),
  method: z.number().int().optional().describe("Payment method identifier"),
  urlReturn: z
    .string()
    .max(250)
    .describe("Return address after the transaction"),
  urlStatus: z
    .string()
    .max(250)
    .optional()
    .describe("Address to which the transaction status is sent"),
  timeLimit: z
    .number()
    .int()
    .optional()
    .describe(
      "Time limit for completing the transaction, 0 - no limit, max 99 (minutes)",
    ),
  channel: z
    .number()
    .int()
    .optional()
    .describe(
      "1 - cards + ApplePay + GooglePay, 2 - transfers, 4 - traditional transfer, 8 - N/A, 16 - all 24/7, 32 - use prepayment, 64 - pay-by-link methods only, 128 - instalments, 256 - wallets, 4096 - cards, 8192 - BLIK, 16384 - all methods except BLIK",
    ),
  waitForResult: z
    .boolean()
    .optional()
    .describe(
      "Determines whether the user is redirected back to the shop right after the payment",
    ),
  shipping: z.number().int().optional().describe("Delivery cost"),
  transferLabel: z
    .string()
    .max(20)
    .optional()
    .describe(
      "Description shown in the transfer title. Allowed characters: [a-z A-Z 0-9 ęółśążźćńĘÓŁŚĄŻŹĆŃ . /\\ :- ]",
    ),
  mobileLib: z
    .literal(1)
    .optional()
    .describe(
      "Sending this parameter is required when using the SDK libraries",
    ),
  sdkVersion: z
    .string()
    .max(10)
    .optional()
    .describe(
      "Mobile library version. Determines whether the transaction is mobile",
    ),
  sign: z
    .string()
    .max(100)
    .describe(
      'Checksum of the parameters: {"sessionId":"str","merchantId":int,"amount":int,"currency":"str","crc":"str"} computed with sha384',
    ),
  encoding: z
    .string()
    .max(15)
    .optional()
    .describe(
      "Encoding of the transmitted characters: ISO-8859-2, UTF-8, Windows-1250",
    ),
  methodRefId: z
    .string()
    .max(250)
    .optional()
    .describe(
      "Special parameter required by some payment flows, e.g. BLIK and one-click cards",
    ),
  cart: z.array(CartParametersSchema).optional().describe("Cart"),
  additional: AdditionalSchema.optional().describe(
    "Additional data about the transaction and the payer",
  ),
  PSU: PSUSchema.optional().describe(
    "Payment Service User. Required when using the blikChargeByCode or blikChargeByAlias methods",
  ),
});

export const VerifyTransactionDataSchema = z.object({
  merchantId: z.number().int().describe("Shop ID"),
  posId: z.number().int().describe("Shop ID (defaults to the merchant ID)"),
  sessionId: z
    .string()
    .max(100)
    .describe("Unique identifier from the merchant's system"),
  amount: z
    .number()
    .int()
    .describe("Transaction amount in grosz, e.g. 1.23 PLN = 123"),
  currency: z.string().max(3).default("PLN").describe("Currency"),
  orderId: z.number().int().describe("Order ID from the Przelewy24 system"),
  sign: z
    .string()
    .describe(
      'Checksum of the parameters: {"sessionId":"str","orderId":int,"amount":int,"currency":"str","crc":"str"} computed with sha384',
    ),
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

// Przelewy24 error code dictionary (P24 texts, kept in Polish)
export const P24ErrorCodes = {
  err00: "Nieprawidłowe wywołanie skryptu",
  err01:
    "Nie uzyskano od sklepu potwierdzenia odebrania odpowiedzi autoryzacyjnej",
  err02: "Nie uzyskano odpowiedzi autoryzacyjnej",
  err03: "To zapytanie było już przetwarzane",
  err04: "Zapytanie autoryzacyjne niekompletne lub niepoprawne",
  err05: "Nie udało się odczytać konfiguracji sklepu internetowego",
  err06: "Nieudany zapis zapytania autoryzacyjnego",
  err07: "Inna osoba dokonuje płatności",
  err08: "Nieustalony status połączenia ze sklepem.",
  err09: "Przekroczono dozwoloną liczbę poprawek danych.",
  err10: "Nieprawidłowa kwota transakcji!",
  err49: "Zbyt wysoki wynik oceny ryzyka transakcji.",
  err51: "Nieprawidłowe wywołanie strony",
  err52: "Błędna informacja zwrotna o sesji!",
  err53: "Błąd transakcji !",
  err54: "Niezgodność kwoty transakcji!",
  err55: "Nieprawidłowy kod odpowiedzi!",
  err56: "Nieprawidłowa karta",
  err57: "Niezgodność flagi TEST!",
  err58: "Nieprawidłowy numer sekwencji!",
  err59: "Nieprawidłowa waluta transakcji!",
  err101:
    "Błąd wywołania strony W żądaniu transakcji brakuje któregoś z wymaganych parametrów lub pojawiła się niedopuszczalna wartość.",
  err102: "Minął czas na dokonanie transakcji",
  err103: "Nieprawidłowa kwota przelewu",
  err104: "Transakcja oczekuje na potwierdzenie.",
  err105: "Transakcja dokonana po dopuszczalnym czasie",
  err161:
    'Żądanie transakcji przerwane przez użytkownika Klient przerwał procedurę płatności wybierając przycisk "Powrót" na stronie wyboru formy płatności.',
  err162:
    'Żądanie transakcji przerwane przez użytkownika Klient przerwał procedurę płatności wybierając przycisk "Rezygnuj" na stronie z instrukcją płatności.',
} as const;

export type P24ErrorCode = keyof typeof P24ErrorCodes;

export type RegisterTransactionData = z.infer<
  typeof RegisterTransactionDataSchema
>;
export type VerifyTransactionData = z.infer<typeof VerifyTransactionDataSchema>;
export type TransactionNotificationData = z.infer<
  typeof TransactionNotificationDataSchema
>;
export type CartParameters = z.infer<typeof CartParametersSchema>;
export type Shipping = z.infer<typeof ShippingSchema>;
export type PSU = z.infer<typeof PSUSchema>;
export type Additional = z.infer<typeof AdditionalSchema>;
export type SignParamsForRegistration = z.infer<
  typeof SignParamsForRegistrationSchema
>;
export type SignParamsForVerification = z.infer<
  typeof SignParamsForVerificationSchema
>;
