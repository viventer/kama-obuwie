import { POST as allegroOrdersCron } from "@/app/api/sync/allegro-orders/route";
import { changeOrderStatusAction } from "@/modules/orders/actions";
import type { ChangeOrderStatus, Order } from "@/modules/orders/schemas";
import { nextId } from "../fixtures/build";
import { buildOffer, type OfferOverrides } from "../fixtures/offer";
import { seedOffer } from "../fixtures/seed";
import { signedQstashRequest } from "../support/qstash";
import { callRouteWithRequest, type RouteHandler } from "../support/route";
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
  const { adminDB } = await import("@/server/firebase");
  const snap = await adminDB.collection("orders").doc(id).get();
  if (!snap.exists) return null;
  return snap.data() as Order;
}

export async function offerSizeAvailability(
  offerId: string,
  size: string,
): Promise<string | null> {
  const { adminDB } = await import("@/server/firebase");
  const snap = await adminDB.collection("offers").doc(offerId).get();
  if (!snap.exists) return null;
  const value = snap.get(`availability.${size}.value`);
  return value == null ? null : String(value);
}

/**
 * The cron call that imports the Allegro orders, signed like QStash does. `delivery` names the QStash message and how
 * many times it was delivered before. Returns the status.
 */
export async function importAllegroOrders(delivery?: {
  messageId: string;
  retried: number;
}): Promise<number> {
  const { status } = await callRouteWithRequest(
    allegroOrdersCron as RouteHandler,
    signedQstashRequest(
      "http://localhost:3000/api/sync/allegro-orders",
      {},
      undefined,
      delivery,
    ),
  );
  return status;
}

export async function ordersByAllegroId(allegroId: string): Promise<Order[]> {
  const { adminDB } = await import("@/server/firebase");
  const snap = await adminDB
    .collection("orders")
    .where("allegroId", "==", allegroId)
    .get();
  return snap.docs.map((doc) => doc.data() as Order);
}

export async function countOrders(): Promise<number> {
  const { adminDB } = await import("@/server/firebase");
  return (await adminDB.collection("orders").get()).size;
}
