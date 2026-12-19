import "server-only";

import { randomBytes } from "node:crypto";
import { after } from "next/server";
import {
  getParcelDates,
  MAX_TRACKING_NUMBERS,
} from "@/integrations/inpost/tracking";
import { publicEnv } from "@/lib/public-env";
import type { StoredOrder } from "@/modules/orders/schemas";
import {
  findStoreOrder,
  findStoreOrdersByEmail,
} from "@/modules/orders/server/queries";
import { saveDeliveryDate } from "@/modules/orders/server/service";
import { AppError, logError } from "@/server/errors";
import { redis } from "@/server/redis";
import { getSentAt } from "../eligibility";
import type { OpenLink, OpenOrder, RequestLink } from "../schemas";
import { sendAccessLinkEmail } from "./emails";
import { clearFormUse } from "./form-guard";
import { hashToken, openSession } from "./session";

// Called by a store guest from `src/app/api/returns`, without an access check: the number with the e-mail, or the link,
// is the proof. `limitFormUse` has already run. No message may say whether an e-mail or a number is known.

const LINK_S = 30 * 60;
/** For all orders together: the guest waits for it. */
const TRACKING_TIMEOUT_MS = 2000;

const linkKey = (token: string) => `returns:link:${hashToken(token)}`;

/**
 * "Dalej" with the order number and the e-mail: opens a session for this one order.
 * Errors: NOT_FOUND, the same for a wrong number, a wrong e-mail and an Allegro order.
 */
export async function openOrder({
  orderNumber,
  email,
}: OpenOrder): Promise<{ orderId: string }> {
  const order = await findStoreOrder(orderNumber, email);
  if (!order) {
    throw new AppError(
      "NOT_FOUND",
      "Nie znaleźliśmy takiego zamówienia. Sprawdź numer i e-mail. Oba muszą być takie jak w wiadomości z potwierdzeniem zamówienia.",
    );
  }
  await saveDeliveryDates([order]);
  await openSession({ email, orderIds: [order.id] });
  await clearFormUse("order", email);
  return { orderId: order.id };
}

/**
 * "Nie mam numeru zamówienia" and "Wyślij nowy link": sends a one-time link when the e-mail has store orders.
 * Everything, the search too, runs after the answer, so neither the answer nor its time tells whether the e-mail is
 * known. A failure is only logged.
 */
export async function requestLink({ email }: RequestLink): Promise<void> {
  after(async () => {
    try {
      const orders = await findStoreOrdersByEmail(email);
      if (orders.length === 0) return;
      const token = randomBytes(32).toString("base64url");
      await redis.set(linkKey(token), { email }, { ex: LINK_S });
      await sendAccessLinkEmail({
        to: email,
        // What follows # never reaches a server log.
        url: `${publicEnv.baseUrl}/info/returns/form/link#${token}`,
      });
    } catch (error) {
      logError("returns.requestLink", error);
    }
  });
}

/**
 * Uses up the link and opens a session for all store orders of its e-mail. Only the button on the page calls it, so a
 * mail scanner that opens the address does not use the link up.
 * Errors: NOT_FOUND when the link was used or has expired.
 */
export async function openLink({ token }: OpenLink): Promise<void> {
  const link = await redis.getdel<{ email: string }>(linkKey(token));
  if (!link) {
    throw new AppError(
      "NOT_FOUND",
      "Ten link już nie działa. Każdy link działa raz, przez 30 minut. Wyślij nowy link.",
    );
  }
  const orders = await findStoreOrdersByEmail(link.email);
  await saveDeliveryDates(orders);
  await openSession({
    email: link.email,
    orderIds: orders.map(({ id }) => id),
  });
}

/**
 * The 60 days count from the delivery, and only InPost knows it. It is asked once, before the guest sees the order.
 * Without an answer or a delivery event the send date counts, so nothing here ever stops the guest.
 */
async function saveDeliveryDates(orders: StoredOrder[]): Promise<void> {
  const parcels = orders.flatMap((order) => {
    const number = order.shipment?.parcelNumbers.at(-1);
    return number && !order.deliveredAt && getSentAt(order)
      ? [{ orderId: order.id, number }]
      : [];
  });
  const chunks = Array.from(
    { length: Math.ceil(parcels.length / MAX_TRACKING_NUMBERS) },
    (_, i) =>
      parcels.slice(i * MAX_TRACKING_NUMBERS, (i + 1) * MAX_TRACKING_NUMBERS),
  );
  await Promise.all(
    chunks.map(async (chunk) => {
      try {
        const dates = await getParcelDates(
          chunk.map(({ number }) => number),
          { timeoutMs: TRACKING_TIMEOUT_MS },
        );
        await Promise.all(
          chunk.map(async ({ orderId, number }) => {
            const deliveredAt = dates.get(number)?.deliveredAt;
            if (deliveredAt) await saveDeliveryDate(orderId, deliveredAt);
          }),
        );
      } catch (error) {
        logError("returns.deliveryDate", error);
      }
    }),
  );
}
