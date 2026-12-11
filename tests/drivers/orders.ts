import { DELETE } from "@/app/api/orders/[id]/route";
import type { Order } from "@/firebase/schemas/ordersSchemas";
import { salesDayFromCreatedAt } from "@/lib/stats/sales";
import { changeOrderStatusAction } from "@/modules/orders/actions";
import type { ChangeOrderStatus } from "@/modules/orders/schemas";
import { nextId } from "../fixtures/build";
import { buildOffer, type OfferOverrides } from "../fixtures/offer";
import { seedOffer } from "../fixtures/seed";
import {
  callRoute,
  type RouteHandler,
  type RouteResult,
} from "../support/route";
import { asRole } from "../support/session";
import { seedAllegroTokenOnlyInFirestore } from "./auth";

/** A DTC offer ready for checkout. It gets a SKU unless `SKU` is passed explicitly (`SKU: undefined` leaves it out). */
export async function seedDtcOffer(
  overrides: OfferOverrides = {},
): Promise<{ id: string; sku?: string }> {
  const assignSku = !Object.hasOwn(overrides, "SKU");
  const sku = assignSku ? nextId("sku") : overrides.SKU;
  const { SKU: _sku, ...rest } = overrides;
  const id = await seedOffer(
    buildOffer({
      sellingPrices: { DTC: "199.00" },
      initialSellingPrices: { DTC: "199.00" },
      availability: { "38": { value: "2" }, "39": { value: "2" } },
      ...rest,
      ...(sku ? { SKU: sku } : {}),
    }),
  );
  return { id, sku };
}

export function deleteOrder(id: string): Promise<RouteResult> {
  return callRoute(DELETE as RouteHandler, {
    method: "DELETE",
    path: `/api/orders/${id}`,
    params: { id },
  });
}

export const changeStatusAsAdmin = (input: ChangeOrderStatus) =>
  asRole("ADMIN", () => changeOrderStatusAction(input));

/** Dummy Allegro credentials and a token. Call it inside a test: the int layer starts without any AL1 variables. */
export async function connectFakeAllegro(): Promise<void> {
  for (const name of [
    "ALLEGRO_CLIENT_ID",
    "ALLEGRO_CLIENT_SECRET",
    "ALLEGRO_USER_AGENT",
    "AL1_CLIENT_ID",
    "AL1_CLIENT_SECRET",
    "AL1_LOGIN",
    "RESPONSIBLE_PERSON_NAME",
  ])
    process.env[name] = "fixture";
  await seedAllegroTokenOnlyInFirestore();
}

export async function readOrder(id: string): Promise<Order | null> {
  const { adminDB } = await import("@/firebase/firebaseAdmin");
  const snap = await adminDB.collection("orders").doc(id).get();
  if (!snap.exists) return null;
  return snap.data() as Order;
}

export async function offerSizeAvailability(
  offerId: string,
  size: string,
): Promise<string | null> {
  const { adminDB } = await import("@/firebase/firebaseAdmin");
  const snap = await adminDB.collection("offers").doc(offerId).get();
  if (!snap.exists) return null;
  const value = snap.get(`availability.${size}.value`);
  return value == null ? null : String(value);
}

/** salesDaily bucket day for an order's createdAt (Europe/Warsaw). */
export function orderSalesDay(createdAt: string): string | null {
  return salesDayFromCreatedAt(createdAt);
}
