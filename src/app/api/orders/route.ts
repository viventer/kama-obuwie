import type { NextRequest } from "next/server";
import { PlaceOrderSchema } from "@/modules/checkout/schemas";
import { placeOrder } from "@/modules/checkout/server/service";
import { AppError, logError } from "@/server/errors";
import { apiResponse } from "@/server/helpers";

export async function POST(request: NextRequest) {
  const body: unknown = await request.json().catch(() => null);
  const parsed = PlaceOrderSchema.safeParse(body);
  if (!parsed.success) {
    return apiResponse("Nieprawidłowe dane zamówienia.", 400);
  }

  try {
    const placed = await placeOrder(parsed.data);
    return apiResponse("Zamówienie zostało utworzone.", 201, {
      ...placed,
      // A tab opened before the deployment reads this after it clears the cart and before it opens the payment.
      order: { summary: { totalToPay: placed.totalToPay } },
    });
  } catch (error) {
    if (error instanceof AppError) return apiResponse(error.message, 409);
    logError("checkout.placeOrder", error);
    return apiResponse("Błąd podczas przetwarzania zamówienia.", 500);
  }
}
