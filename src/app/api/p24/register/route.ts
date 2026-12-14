import { type NextRequest, NextResponse } from "next/server";
import { RegisterPaymentSchema } from "@/modules/checkout/schemas";
import { registerPayment } from "@/modules/checkout/server/service";
import { toErrorResponse } from "@/server/api-response";

export async function POST(request: NextRequest) {
  const body: unknown = await request.json().catch(() => null);
  const parsed = RegisterPaymentSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { message: "Nieprawidłowe dane żądania" },
      { status: 400 },
    );
  }
  const { orderId } = parsed.data;

  try {
    const { url } = await registerPayment(orderId);
    return NextResponse.json({ url });
  } catch (error) {
    return toErrorResponse(
      error,
      `checkout.registerPayment ${orderId}`,
      "Nie udało się zarejestrować transakcji",
    );
  }
}
