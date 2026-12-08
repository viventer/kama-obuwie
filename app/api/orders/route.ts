import {
  FrontendOrder,
  FrontendOrderSchema,
  Order,
  OrderWithId,
} from "@/firebase/schemas/ordersSchemas";
import { getDocumentFromAdminDB } from "@/firebase/getters";
import { transformOrderToEmailOrderData } from "@/helpers/orders";
import { sendOrderEmail } from "@/server-actions/emails/orderEmails";
import { apiResponse } from "@/server-actions/helpers";
import {
  createOrder,
  transformFrontendOrderToOrder,
} from "@/server-actions/orders/orders";
import { NextRequest } from "next/server";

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
  try {
    const order: Order = await transformFrontendOrderToOrder(body);
    id = await createOrder(order);
  } catch (error) {
    return apiResponse("Błąd podczas przetwarzania zamówienia.", 500);
  }

  // Zamówienie utworzone - dalsze błędy (odczyt, email) nie mogą go unieważnić.
  let createdOrder: OrderWithId | null = null;
  try {
    const { data } = await getDocumentFromAdminDB<OrderWithId>("orders", id);
    createdOrder = data;
  } catch (error) {
    console.error("Błąd podczas pobierania utworzonego zamówienia:", error);
  }

  if (createdOrder) {
    try {
      await sendOrderEmail({
        templateName: "orderCreated",
        to: createdOrder.buyer.email,
        subject: "Potwierdzenie złożenia zamówienia",
        emailOrderData: transformOrderToEmailOrderData(createdOrder),
      });
    } catch (error) {
      console.error("Błąd podczas wysyłania emaila:", error);
    }
  }

  return apiResponse("Zamówienie zostało utworzone.", 201, {
    id,
    order: createdOrder,
  });
}
