import "server-only";

import { getAllegroUserAccessToken } from "@/integrations/allegro/auth";
import { AllegroError } from "@/integrations/allegro/client";
import { changeAvailability } from "@/modules/offers/server/service";
import type { Refund, StoredOrder } from "@/modules/orders/schemas";
import { getOrder } from "@/modules/orders/server/queries";
import {
  saveRefund,
  updateAllegroOrderStatus,
} from "@/modules/orders/server/service";
import { type Actor, authorize } from "@/server/auth/permissions";
import { AppError, logError } from "@/server/errors";
import { getRefundMethod, REFUND_REFUSALS } from "../refund-method";
import type {
  CreateReturnForm,
  RecordTransferRefund,
  RefundAllegroPayment,
  RefundResult,
} from "../schemas";
import { hasAllegroRefund, sendAllegroRefund } from "./allegroRefunds";
import { refundDocumentHtml, returnFormHtml } from "./documents";
import { createPdf, getPdfLink } from "./pdf";
import {
  closeRefundAttempt,
  type RefundAttempt,
  startRefundAttempt,
  unlockRefundAttempt,
} from "./refund-attempt";

const pln = (grosze: number) => ({
  amount: (grosze / 100).toFixed(2),
  currency: "PLN" as const,
});
const toGrosze = (amount: string) => Math.round(Number(amount) * 100);

/** What the user reads when a step after the saved refund fails. */
const WARNINGS = {
  allegroStatus:
    "Zwrot został zapisany, ale Allegro nie dostało statusu „anulowane”. Zmień go w panelu Allegro.",
  stock:
    "Zwrot został zapisany, ale stan magazynowy nie zmienił się wszędzie (sklep, Allegro lub Google). Sprawdź go w ofercie.",
  document:
    "Zwrot został zapisany, ale potwierdzenie nie powstało. Pobierz je z menu zamówienia („Potwierdzenie zwrotu wpłaty”).",
};

/**
 * Sends the money back through Allegro and records it: reserve the refund, send the money, save the refund (and cancel
 * the order when everything is returned), then the Allegro status, the stock and the confirmation. From the save on,
 * a failed step is a warning and the refund stays.
 */
export async function refundAllegroPayment(
  actor: Actor,
  input: RefundAllegroPayment,
): Promise<RefundResult> {
  authorize(actor, "panel.access");

  const order = await requireOrder(actor, input.orderId);
  const method = getRefundMethod(order);
  if (method !== "ALLEGRO") {
    throw new AppError("CONFLICT", REFUND_REFUSALS[method]);
  }
  const allegroOrderId = order.allegroId!;
  const paymentId = order.allegroPayment!.id;
  const refund = buildRefund(order, input);
  const isFull = refund.type === "FULL";

  // Before the attempt: without a token no request leaves, so nothing has to be repeated later.
  await getAllegroUserAccessToken().catch((error) => {
    logError("returns.refund.token", error, order.id);
    throw new AppError(
      "EXTERNAL",
      "Brak połączenia z Allegro. Wpłata nie została zwrócona.",
    );
  });

  const attempt = await startRefundAttempt(order.id, refund);
  await sendMoney(order.id, { paymentId, allegroOrderId }, attempt);

  try {
    await saveRefund(actor, order.id, attempt.refund, { cancelOrder: isFull });
  } catch (error) {
    logError("returns.refund.save", error, order.id);
    await unlockRefundAttempt(order.id).catch(() => {});
    throw new AppError(
      "EXTERNAL",
      "Allegro przyjęło zwrot, ale nie zapisał się on w zamówieniu. Powtórz go z tymi samymi danymi, pieniądze nie zostaną wysłane drugi raz.",
    );
  }
  await closeAttempt(order.id);

  const warnings: RefundResult["warnings"] = [];
  if (isFull) {
    await updateAllegroOrderStatus(actor, allegroOrderId, "CANCELLED").catch(
      (error) => {
        logError("returns.refund.allegroStatus", error, order.id);
        warnings.push(WARNINGS.allegroStatus);
      },
    );
  }
  return finishRefund(actor, order, attempt.refund, warnings);
}

/** For cash on delivery: the seller has already sent the money by bank transfer, the app only records it. */
export async function recordTransferRefund(
  actor: Actor,
  { orderId, items }: RecordTransferRefund,
): Promise<RefundResult> {
  authorize(actor, "panel.access");

  const order = await requireOrder(actor, orderId);
  const method = getRefundMethod(order);
  if (method !== "TRANSFER") {
    throw new AppError(
      "CONFLICT",
      method === "ALLEGRO"
        ? "To zamówienie nie jest za pobraniem. Zwróć wpłatę przez Allegro."
        : REFUND_REFUSALS[method],
    );
  }

  const left = new Map<string, number>();
  for (const { offerId, quantity } of items) {
    left.set(offerId, (left.get(offerId) ?? 0) + quantity);
  }
  const lineItems = order.lineItems.flatMap((item) => {
    const offerId = item.offer.allegroId ?? "";
    const quantity = Math.min(item.quantity, left.get(offerId) ?? 0);
    if (quantity === 0) return [];
    left.set(offerId, left.get(offerId)! - quantity);
    return {
      id: item.id,
      type: "AMOUNT" as const,
      quantity,
      value: pln(toGrosze(item.price.amount) * quantity),
    };
  });
  if (lineItems.length === 0) {
    throw new AppError(
      "INVALID",
      "Zwracane produkty nie pasują do zamówienia.",
    );
  }
  const refund: Refund = {
    type: "FULL",
    amount: pln(sumGrosze(lineItems)),
    reason: "REFUND",
    lineItems,
  };

  await startRefundAttempt(order.id, refund);
  try {
    await saveRefund(actor, order.id, refund);
  } finally {
    await closeAttempt(order.id);
  }
  return finishRefund(actor, order, refund, []);
}

/** A link to the confirmation of the refund. Creates the document when it failed at the time of the refund. */
export async function getRefundDocumentLink(
  actor: Actor,
  orderId: string,
): Promise<string> {
  authorize(actor, "panel.access");

  const order = await requireOrder(actor, orderId);
  const filePath = order.refund?.refundDocument?.filePath;
  if (filePath) return getPdfLink(filePath);
  if (!order.refund || order.refund.type === "NONE") {
    throw new AppError("NOT_FOUND", "Brak potwierdzenia zwrotu wpłaty.");
  }
  return createRefundDocument(actor, order, order.refund);
}

/** The statement of withdrawal for a return from Allegro. Returns a signed link. */
export async function createReturnForm(
  actor: Actor,
  { orderId, items }: CreateReturnForm,
): Promise<string> {
  authorize(actor, "panel.access");

  const { buyer, delivery, createdAt } = await requireOrder(actor, orderId);
  const name =
    [buyer.firstName, buyer.lastName].filter(Boolean).join(" ") ||
    buyer.companyName;
  if (!name) {
    throw new AppError(
      "INVALID",
      "Brak imienia i nazwiska lub nazwy firmy kupującego",
    );
  }
  const html = returnFormHtml({
    items,
    orderDate: createdAt,
    buyer: {
      name,
      allegroLogin: buyer.login ?? "",
      street: delivery?.address?.street ?? "",
      city: delivery?.address?.city ?? "",
      zipCode: delivery?.address?.zipCode ?? "",
      country: "Polska",
    },
  });
  const margin = { top: "20px", bottom: "20px", left: "20px", right: "20px" };
  return (await createPdf("return-forms", html, { margin })).url;
}

async function requireOrder(actor: Actor, id: string): Promise<StoredOrder> {
  const order = await getOrder(actor, id);
  if (!order) throw new AppError("NOT_FOUND", "Zamówienie nie istnieje.");
  return order;
}

const sumGrosze = (lineItems: NonNullable<Refund["lineItems"]>): number =>
  lineItems.reduce((sum, { value }) => sum + toGrosze(value?.amount ?? "0"), 0);

/** Every line of the order has to be in the input. Allegro checks that the sum fits the payment. */
function buildRefund(order: StoredOrder, input: RefundAllegroPayment): Refund {
  const lines = new Map(input.lineItems.map((line) => [line.id, line]));
  if (
    lines.size !== order.lineItems.length ||
    input.lineItems.length !== lines.size ||
    order.lineItems.some(({ id }) => !lines.has(id))
  ) {
    throw new AppError(
      "CONFLICT",
      "Zamówienie zmieniło się w międzyczasie. Odśwież stronę.",
    );
  }

  const lineItems = order.lineItems.map(({ id, quantity: ordered }) => {
    const { quantity, amount } = lines.get(id)!;
    if (quantity > ordered) {
      throw new AppError(
        "INVALID",
        "Ilość zwracanego produktu nie może być większa niż zamówiona.",
      );
    }
    return {
      id,
      type: "AMOUNT" as const,
      quantity,
      value: pln(toGrosze(amount)),
    };
  });
  const total = sumGrosze(lineItems);
  if (total <= 0) {
    throw new AppError("INVALID", "Kwota zwrotu musi być większa niż 0.");
  }

  return {
    type: lineItems.every(
      ({ quantity }, index) => quantity === order.lineItems[index].quantity,
    )
      ? "FULL"
      : "PARTIAL",
    amount: pln(total),
    reason: input.reason,
    lineItems,
    delivery: { amount: "0", currency: "PLN" },
    sellerComment: input.sellerComment,
  };
}

async function sendMoney(
  orderId: string,
  payment: { paymentId: string; allegroOrderId: string },
  attempt: RefundAttempt,
): Promise<void> {
  try {
    if (
      attempt.repeated &&
      (await hasAllegroRefund(payment.paymentId, attempt))
    )
      return;
  } catch (error) {
    await unlockRefundAttempt(orderId);
    throw error;
  }

  try {
    await sendAllegroRefund(payment, attempt);
  } catch (error) {
    if (isRefusal(error)) {
      await closeRefundAttempt(orderId);
      throw error;
    }
    logError("returns.refund.send", error, orderId);
    await unlockRefundAttempt(orderId);
    throw new AppError(
      "EXTERNAL",
      "Allegro nie potwierdziło zwrotu. Powtórz go z tymi samymi danymi, pieniądze nie zostaną wysłane drugi raz.",
    );
  }
}

/** Allegro answered and did not send the money. A timeout, a conflict or a 5xx leaves the result unknown. */
const isRefusal = (error: unknown): boolean =>
  error instanceof AllegroError &&
  error.status >= 400 &&
  error.status < 500 &&
  error.status !== 408 &&
  error.status !== 409;

/** The order already holds the refund and blocks the next one, so a leftover attempt does no harm. */
const closeAttempt = (orderId: string): Promise<void> =>
  closeRefundAttempt(orderId).catch((error) =>
    logError("returns.refund.closeAttempt", error, orderId),
  );

/** Puts the returned pairs back on stock and creates the confirmation. */
async function finishRefund(
  actor: Actor,
  order: StoredOrder,
  refund: Refund,
  warnings: RefundResult["warnings"],
): Promise<RefundResult> {
  const returned = order.lineItems.flatMap((item) => {
    const quantity = refund.lineItems?.find(
      ({ id }) => id === item.id,
    )?.quantity;
    return quantity ? { ...item, quantity } : [];
  });
  // Each failed item is already logged there.
  const stock = await changeAvailability(actor, {
    items: returned,
    salesChannel: order.salesChannel,
    eventType: "return",
  });
  if (stock.warnings.length > 0) warnings.push(WARNINGS.stock);

  const documentUrl = await createRefundDocument(actor, order, refund).catch(
    (error) => {
      logError("returns.refund.document", error, order.id);
      warnings.push(WARNINGS.document);
      return null;
    },
  );
  return { warnings, documentUrl };
}

async function createRefundDocument(
  actor: Actor,
  order: StoredOrder,
  refund: Refund,
): Promise<string> {
  const items = (refund.lineItems ?? []).flatMap(({ id, quantity, value }) => {
    const offer = order.lineItems.find((item) => item.id === id)?.offer;
    if (!offer || !quantity) return [];
    return {
      name: offer.name ?? offer.signature,
      quantity,
      value: value?.amount ?? "0",
    };
  });
  const margin = { top: "15px", bottom: "15px", left: "15px", right: "15px" };
  const { filePath, url } = await createPdf(
    "refund-documents",
    refundDocumentHtml(items),
    { landscape: true, margin },
  );
  await saveRefund(actor, order.id, {
    ...refund,
    refundDocument: { items, filePath },
  });
  return url;
}
