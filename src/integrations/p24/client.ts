import "server-only";

import { randomBytes } from "node:crypto";
import { z } from "zod";
import { getP24Env } from "@/server/env";
import {
  RegisterResponseSchema,
  type RegisterTransactionRequest,
  TransactionBySessionIdResponseSchema,
  VerifyResponseSchema,
  type VerifyTransactionRequest,
} from "./schemas";
import { computeP24Sign } from "./sign";

const TIMEOUT_MS = 10_000;

const ErrorResponseSchema = z.object({
  error: z.union([z.string(), z.array(z.object({ message: z.string() }))]),
});

/** A failed P24 request. The message is for the log only; it holds no key and no full response. */
export class P24Error extends Error {
  /** 0 when P24 did not answer. */
  status: number;
  /** The short reason P24 gave, e.g. "Request already exists". Empty when it gave none. */
  reason: string;

  constructor(message: string, status: number, reason = "") {
    super(message);
    this.name = "P24Error";
    this.status = status;
    this.reason = reason;
  }
}

export interface RegisterTransactionInput {
  orderId: string;
  orderNumber: string;
  /** In grosz. */
  amount: number;
  email: string;
}

/** Opens a payment session. `url` is the P24 page where the customer pays. */
export async function registerTransaction({
  orderId,
  orderNumber,
  amount,
  email,
}: RegisterTransactionInput): Promise<{ sessionId: string; url: string }> {
  assertGrosze(amount);
  const env = getP24Env();
  const merchantId = Number(env.P24_MERCHANT_ID);
  const sessionId = randomBytes(16).toString("hex");

  const body: RegisterTransactionRequest = {
    merchantId,
    posId: merchantId,
    sessionId,
    amount,
    currency: "PLN",
    description: `Wpłata za zamówienie nr #${orderNumber} w sklepie Kama Obuwie`,
    email,
    country: "PL",
    language: "pl",
    urlReturn: `${env.NEXT_PUBLIC_BASE_URL}/order/thank-you/${orderId}`,
    urlStatus: `${env.NEXT_PUBLIC_BASE_URL}/api/p24/status`,
    waitForResult: false,
    sign: computeP24Sign({
      sessionId,
      merchantId,
      amount,
      currency: "PLN",
      crc: env.P24_CRC,
    }),
  };
  const { data } = await p24Request(RegisterResponseSchema, {
    method: "POST",
    path: "/transaction/register",
    body,
  });
  return {
    sessionId,
    url: `${env.NEXT_PUBLIC_P24_BASE_URL}/trnRequest/${data.token}`,
  };
}

/** Accepts a payment. P24 settles it with the shop only after this call. Returns false for an unexpected answer. */
export async function verifyTransaction({
  sessionId,
  amount,
  orderId,
}: {
  sessionId: string;
  amount: number;
  /** Transaction number at P24, not our order. */
  orderId: number;
}): Promise<boolean> {
  assertGrosze(amount);
  const env = getP24Env();
  const merchantId = Number(env.P24_MERCHANT_ID);

  const body: VerifyTransactionRequest = {
    merchantId,
    posId: merchantId,
    sessionId,
    amount,
    currency: "PLN",
    orderId,
    sign: computeP24Sign({
      sessionId,
      orderId,
      amount,
      currency: "PLN",
      crc: env.P24_CRC,
    }),
  };
  const { data } = await p24Request(VerifyResponseSchema, {
    method: "PUT",
    path: "/transaction/verify",
    body,
  });
  return data.status === "success";
}

export type P24Payment =
  | { state: "unpaid" }
  | { state: "verified" | "unverified"; orderId: number };

/**
 * Reads the transaction at P24 by our session id.
 * "verified" is status 2 and "unverified" is status 1 (paid, waiting for our verify);
 * both require the same session, amount and currency. Throws when P24 cannot be read.
 * P24 answers 404 for a session the customer has not opened yet (checked in the sandbox): that is "unpaid".
 */
export async function lookupTransaction(
  sessionId: string,
  amount: number,
  timeoutMs?: number,
): Promise<P24Payment> {
  const data = await readTransaction(sessionId, timeoutMs);
  if (data?.status !== 1 && data?.status !== 2) return { state: "unpaid" };
  if (
    data.sessionId !== sessionId ||
    data.amount !== amount ||
    data.currency !== "PLN"
  ) {
    throw new Error(
      `P24 lookup: transaction details do not match session ${sessionId}`,
    );
  }
  return {
    orderId: data.orderId,
    state: data.status === 2 ? "verified" : "unverified",
  };
}

/** The transaction as P24 has it, or null for a session that was never opened (404). Throws when P24 cannot be read. */
export async function readTransaction(
  sessionId: string,
  timeoutMs?: number,
): Promise<
  z.output<typeof TransactionBySessionIdResponseSchema>["data"] | null
> {
  try {
    const { data } = await p24Request(TransactionBySessionIdResponseSchema, {
      method: "GET",
      path: `/transaction/by/sessionId/${encodeURIComponent(sessionId)}`,
      timeoutMs,
    });
    return data;
  } catch (error) {
    if (error instanceof P24Error && error.status === 404) return null;
    throw error;
  }
}

export function assertGrosze(amount: number): void {
  if (!Number.isInteger(amount)) {
    throw new Error("P24: the amount must be a whole number of grosze");
  }
}

export async function p24Request<S extends z.ZodType>(
  responseSchema: S,
  {
    method,
    path,
    body,
    timeoutMs = TIMEOUT_MS,
  }: {
    method: "GET" | "POST" | "PUT";
    path: string;
    body?: object;
    timeoutMs?: number;
  },
): Promise<z.output<S>> {
  const env = getP24Env();
  const credentials = Buffer.from(
    `${env.P24_MERCHANT_ID}:${env.P24_API_KEY}`,
  ).toString("base64");

  let response: Response;
  let payload: unknown;
  try {
    response = await fetch(`${env.NEXT_PUBLIC_P24_API_BASE_URL}${path}`, {
      method,
      headers: {
        "Content-Type": "application/json",
        Authorization: `Basic ${credentials}`,
      },
      body: body && JSON.stringify(body),
      signal: AbortSignal.timeout(timeoutMs),
      cache: "no-store",
    });
    payload = parseJson(await response.text());
  } catch (error) {
    const reason = error instanceof Error ? error.name : "unknown";
    throw new P24Error(`P24 ${method} ${path}: no answer (${reason})`, 0);
  }

  if (!response.ok) {
    const reason = errorText(payload);
    throw new P24Error(
      `P24 ${method} ${path}: HTTP ${response.status}${reason && `, ${reason}`}`,
      response.status,
      reason,
    );
  }
  const parsed = responseSchema.safeParse(payload);
  if (!parsed.success) {
    const fields = parsed.error.issues.map((issue) => issue.path.join("."));
    throw new P24Error(
      `P24 ${method} ${path}: unexpected answer, fields: ${fields.join(", ")}`,
      response.status,
    );
  }
  return parsed.data;
}

function parseJson(text: string): unknown {
  try {
    return JSON.parse(text);
  } catch {
    return undefined;
  }
}

/** A text, or for a refused refund (409) a list with a `message` each. Only the reason: the rest of the list is ours. */
function errorText(payload: unknown): string {
  const { data } = ErrorResponseSchema.safeParse(payload);
  if (!data) return "";
  const { error } = data;
  const reason =
    typeof error === "string"
      ? error
      : error.map(({ message }) => message).join(", ");
  return reason.slice(0, 200);
}
