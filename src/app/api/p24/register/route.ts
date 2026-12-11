import type { NextRequest } from "next/server";
import { RegisterPaymentSchema } from "@/modules/checkout/schemas";
import { registerPayment } from "@/modules/checkout/server/service";
import { AppError, type ErrorCode, logError } from "@/server/errors";
import { apiErrorResponse, apiResponse } from "@/server/helpers";

const STATUS_CODES: Partial<Record<ErrorCode, number>> = {
  NOT_FOUND: 400,
  CONFLICT: 409,
  EXTERNAL: 503,
};

export async function POST(request: NextRequest) {
  const body: unknown = await request.json().catch(() => null);
  const parsed = RegisterPaymentSchema.safeParse(body);
  if (!parsed.success) {
    return apiErrorResponse("Nieprawidłowe dane żądania", 400);
  }
  const { orderId } = parsed.data;

  try {
    const { url } = await registerPayment(orderId);
    return apiResponse("Transakcja zarejestrowana pomyślnie.", 200, { url });
  } catch (error) {
    if (error instanceof AppError) {
      return apiErrorResponse(error.message, STATUS_CODES[error.code] ?? 500);
    }
    logError("checkout.registerPayment", error, orderId);
    return apiErrorResponse("Nie udało się zarejestrować transakcji", 500);
  }
}
