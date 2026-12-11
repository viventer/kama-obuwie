import { POST } from "@/app/api/orders/route";
import type { PlaceOrder } from "@/modules/checkout/schemas";
import {
  callRoute,
  type RouteHandler,
  type RouteResult,
} from "../support/route";

/** Storefront checkout: POST /api/orders with a PlaceOrder body (cart + form). */
export function placeOrder(body: PlaceOrder): Promise<RouteResult> {
  return callRoute(POST as RouteHandler, {
    method: "POST",
    path: "/api/orders",
    body,
  });
}
