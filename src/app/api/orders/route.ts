import { NextRequest } from "next/server";
import { transformOrderToEmailOrderData } from "@/modules/orders/emailData";
import {
  FrontendOrder,
  FrontendOrderSchema,
  Order,
  OrderWithId,
} from "@/modules/orders/schemas";
import { createOrder } from "@/modules/orders/server/createOrder";
import { transformFrontendOrderToOrder } from "@/modules/orders/server/frontendOrder";
import { sendOrderEmail } from "@/modules/orders/server/orderEmails";
import { apiResponse } from "@/server/helpers";

const EMAIL_TIMEOUT_MS = 5000;

export async function POST(request: NextRequest) {
  let body: FrontendOrder;
  try {
    body = await request.json();
  } catch {
    return apiResponse("Nieprawidłowe dane zamówienia.", 400);
  }

  try {
    FrontendOrderSchema.parse(body);
  } catch (error) {
    return apiResponse("Nieprawidłowe dane zamówienia.", 400);
  }

  let id: string;
  let order: Order;
  try {
    order = await transformFrontendOrderToOrder(body);
    id = await createOrder(order);
  } catch (error) {
    return apiResponse("Błąd podczas przetwarzania zamówienia.", 500);
  }

  // Email wysyłamy w ramach żądania (Cloud Run/App Hosting może dławić CPU po
  // wysłaniu odpowiedzi, więc after() nie gwarantuje wysyłki), ale z limitem
  // czasu, żeby checkout nie wisiał na Resend. Błąd emaila nie wpływa na zamówienie.
  const createdOrder: OrderWithId = { ...order, id };
  try {
    await Promise.race([
      sendOrderEmail({
        templateName: "orderCreated",
        to: createdOrder.buyer.email,
        subject: "Potwierdzenie złożenia zamówienia",
        emailOrderData: transformOrderToEmailOrderData(createdOrder),
      }),
      new Promise<never>((_, reject) =>
        setTimeout(
          () => reject(new Error("Przekroczono limit czasu wysyłki emaila")),
          EMAIL_TIMEOUT_MS,
        ),
      ),
    ]);
  } catch (error) {
    console.error("Błąd podczas wysyłania emaila:", error);
  }

  return apiResponse("Zamówienie zostało utworzone.", 201, {
    id,
    order: createdOrder,
  });
}
