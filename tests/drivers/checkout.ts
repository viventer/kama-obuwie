import { POST } from "@/app/api/orders/route";
import type { FrontendOrder } from "@/firebase/schemas/ordersSchemas";
import { callRoute, type RouteHandler, type RouteResult } from "../support/route";

/** Checkout sklepu: POST /api/orders z ciałem FrontendOrder (koszyk + formularz). */
export function placeOrder(body: FrontendOrder): Promise<RouteResult> {
  return callRoute(POST as RouteHandler, {
    method: "POST",
    path: "/api/orders",
    body,
  });
}
