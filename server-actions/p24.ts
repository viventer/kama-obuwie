"use server";

import {
  RegisterTransactionData,
  SignParamsForRegistration,
  SignParamsForRegistrationSchema,
  SignParamsForVerification,
  SignParamsForVerificationSchema,
  VerifyTransactionData,
} from "@/firebase/schemas/p24Schemas";
import { computeP24Sign } from "@/helpers/p24Sign";
import axios from "axios";
import crypto from "crypto";
import { handleP24ApiError } from "./errorHandlers";

// Read per call, so the int tests can point the module at a local server and set their own CRC.
function getP24Env() {
  return {
    merchantId: process.env.P24_MERCHANT_ID!,
    crc: process.env.P24_CRC!,
    baseUrl: process.env.NEXT_PUBLIC_P24_API_BASE_URL!,
    apiKey: process.env.P24_API_KEY!,
    appBaseUrl: process.env.NEXT_PUBLIC_BASE_URL!,
  };
}

function getP24Headers() {
  const { merchantId, apiKey } = getP24Env();
  const credentials = Buffer.from(`${merchantId}:${apiKey}`).toString(
    "base64"
  );

  return {
    "Content-Type": "application/json",
    Authorization: `Basic ${credentials}`,
  };
}

function getSign(
  type: "registration" | "verification",
  sessionId: string,
  amount: number,
  orderId?: number
): string {
  const { merchantId, crc } = getP24Env();
  let params: SignParamsForRegistration | SignParamsForVerification;
  if (type === "verification" && orderId) {
    params = {
      sessionId,
      orderId: orderId,
      amount: amount,
      currency: "PLN",
      crc,
    };
    SignParamsForVerificationSchema.parse(params);
  } else if (type === "registration") {
    params = {
      sessionId,
      merchantId: Number(merchantId),
      amount: amount,
      currency: "PLN",
      crc,
    };
    SignParamsForRegistrationSchema.parse(params);
  } else {
    throw new Error("Invalid parameters for sign generation");
  }

  return computeP24Sign(params);
}

export async function registerTransaction(
  transactionData: Pick<
    RegisterTransactionData,
    "amount" | "email" | "channel"
  >,
  orderId: string,
  orderNumber: string
): Promise<{
  token: string;
  sessionId: string;
}> {
  const { merchantId, appBaseUrl, baseUrl } = getP24Env();
  const sessionId = crypto.randomBytes(16).toString("hex");
  const sign = getSign("registration", sessionId, transactionData.amount);

  const requestBody: RegisterTransactionData = {
    merchantId: Number(merchantId),
    posId: Number(merchantId),
    sessionId,
    amount: transactionData.amount,
    currency: "PLN",
    description: `Wpłata za zamówienie nr #${orderNumber} w sklepie Kama Obuwie`,
    email: transactionData.email,
    country: "PL",
    language: "pl",
    urlReturn: `${appBaseUrl}/order/thank-you/${orderId}`,
    urlStatus: `${appBaseUrl}/api/p24/status`,
    waitForResult: false,
    sign,
  };

  try {
    const response = await axios.post(
      `${baseUrl}/transaction/register`,
      requestBody,
      {
        headers: getP24Headers(),
      }
    );

    return {
      token: response.data.data.token,
      sessionId,
    };
  } catch (err) {
    handleP24ApiError(err, "Error while registering the transaction in Przelewy24.");
  }
}

export async function verifyTransaction(
  transactionData: Pick<
    VerifyTransactionData,
    "sessionId" | "amount" | "orderId"
  >
): Promise<{
  sessionId: string;
  status: string;
}> {
  const sign = getSign(
    "verification",
    transactionData.sessionId,
    transactionData.amount,
    transactionData.orderId
  );

  const { merchantId, baseUrl } = getP24Env();
  const requestBody: VerifyTransactionData = {
    merchantId: Number(merchantId),
    posId: Number(merchantId),
    sessionId: transactionData.sessionId,
    amount: transactionData.amount,
    currency: "PLN",
    orderId: transactionData.orderId,
    sign,
  };

  try {
    const response = await axios.put(
      `${baseUrl}/transaction/verify`,
      requestBody,
      {
        headers: getP24Headers(),
      }
    );

    return {
      sessionId: transactionData.sessionId,
      status: response.data.data.status,
    };
  } catch (err) {
    handleP24ApiError(err, "Error while verifying the transaction in Przelewy24.");
  }
}
