import { type NextRequest, NextResponse } from "next/server";
import { PlaceOrderSchema } from "@/modules/checkout/schemas";
import { placeOrder } from "@/modules/checkout/server/service";
import { toErrorResponse } from "@/server/api-response";

export async function POST(request: NextRequest) {
  const body: unknown = await request.json().catch(() => null);
  const parsed = PlaceOrderSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { message: "Nieprawidłowe dane zamówienia." },
      { status: 400 },
    );
  }

  try {
    const placed = await placeOrder(parsed.data);
    return NextResponse.json(
      {
        ...placed,
        // A tab opened before the deployment reads this after it clears the cart and before it opens the payment.
        order: { summary: { totalToPay: placed.totalToPay } },
      },
      { status: 201 },
    );
  } catch (error) {
    return toErrorResponse(
      error,
      "checkout.placeOrder",
      "Błąd podczas przetwarzania zamówienia.",
    );
  }
}
