import "server-only";

import { pln, toGrosze } from "@/lib/money";
import { changeAvailability } from "@/modules/offers/server/service";
import type { StoredOrder } from "@/modules/orders/schemas";
import { readOrdersByIds } from "@/modules/orders/server/queries";
import type { Actor } from "@/server/auth/permissions";
import { AppError, logError } from "@/server/errors";
import type { HistoryActor, StoredStoreReturn } from "../schemas";
import { type RefundDocumentItem, refundDocumentHtml } from "./documents";
import {
  buildReturnEmail,
  sendLoweredRefundEmail,
  sendRefundedEmail,
} from "./emails";
import { createPdf } from "./pdf";
import { changeReturn } from "./return-document";

// The steps after an approval that are not about the money at P24. No access check here: the operations made it, and the
// P24 notification has no session.

const WARNINGS = {
  document:
    "Wpłata jest zwrócona, ale dokument zwrotu nie powstał. Ponów ten krok.",
  email:
    "Wpłata jest zwrócona, ale e-mail do klienta nie został wysłany. Ponów ten krok.",
};

/** The order of a return, or NOT_FOUND. */
export async function readOrderOf({
  orderId,
}: StoredStoreReturn): Promise<StoredOrder> {
  const [order] = await readOrdersByIds([orderId]);
  if (!order) throw new AppError("NOT_FOUND", "Zamówienie nie istnieje.");
  return order;
}

/**
 * Puts the pairs of `lineIds` back on stock, one line at a time, and saves the result of each before the next one. The
 * caller has just moved `stockRestoreStartedAt` in a transaction, so nobody else works on these lines. Never throws.
 */
export async function restoreStock(
  actor: Actor,
  { id, refund }: StoredStoreReturn,
  order: StoredOrder,
  lineIds: string[],
): Promise<{ warnings: string[]; hasFailed: boolean }> {
  const warnings: string[] = [];
  let hasFailed = false;
  for (const { lineItemId, restock } of refund?.lines ?? []) {
    const item = order.lineItems.find((line) => line.id === lineItemId);
    if (!item || restock === 0 || !lineIds.includes(lineItemId)) continue;
    const { name, signature, size } = item.offer;
    const label = `${name ?? signature}, rozmiar ${size ?? "–"}`;
    try {
      const { stock, warnings: failures } = await changeAvailability(actor, {
        items: [{ ...item, quantity: restock }],
        salesChannel: order.salesChannel,
      });
      const [result] = stock;
      if (result === "SAVED" || result === "FAILED") {
        await changeReturn(id, (current) =>
          addStockResult(current, lineItemId, result),
        );
      }
      if (result === "FAILED") {
        hasFailed = true;
        warnings.push(`Buty nie wróciły na stan: ${label}. Ponów ten krok.`);
      } else if (result !== "SAVED") {
        warnings.push(
          `Nie wiadomo, czy buty wróciły na stan: ${label}. Sprawdź stan ręcznie w ofercie.`,
        );
      } else if (failures.length > 0) {
        warnings.push(
          `Buty wróciły na stan w sklepie, ale nie w Allegro lub Google: ${label}. Sprawdź ofertę.`,
        );
      }
    } catch (error) {
      // The stock may have changed, so the line stays without a result and is never repeated.
      logError("returns.refund.stock", error, id);
      warnings.push(
        `Nie wiadomo, czy buty wróciły na stan: ${label}. Sprawdź stan ręcznie w ofercie.`,
      );
    }
  }
  return { warnings, hasFailed };
}

function addStockResult(
  {
    refund,
    stockRestoredLineIds = [],
    stockFailedLineIds = [],
  }: StoredStoreReturn,
  lineItemId: string,
  result: "SAVED" | "FAILED",
) {
  if (result === "FAILED") {
    return { stockFailedLineIds: [...stockFailedLineIds, lineItemId] };
  }
  const restored = [...stockRestoredLineIds, lineItemId];
  const isAll = refund?.lines.every(
    (line) => line.restock === 0 || restored.includes(line.lineItemId),
  );
  return {
    stockRestoredLineIds: restored,
    ...(isAll && { stockRestoredAt: new Date().toISOString() }),
  };
}

/** The document and the e-mail after the money was sent. Each one that fails is a warning. Never throws. */
export async function finishRefund(
  storeReturn: StoredStoreReturn,
  by: HistoryActor,
): Promise<string[]> {
  const warnings: string[] = [];
  await createRefundDocument(storeReturn).catch((error) => {
    logError("returns.refund.document", error, storeReturn.id);
    warnings.push(WARNINGS.document);
  });
  await sendRefundEmail(storeReturn).catch(async (error) => {
    logError("returns.refund.email", error, storeReturn.id);
    warnings.push(WARNINGS.email);
    await noteFailedEmail(storeReturn.id, by, "o zwrocie wpłaty");
  });
  return warnings;
}

/** An entry in the history for an e-mail that was not sent. `about` completes "E-mail …". Never throws. */
export const noteFailedEmail = (
  returnId: string,
  by: HistoryActor,
  about: string,
): Promise<unknown> =>
  changeReturn(returnId, () => ({}), {
    by,
    text: `E-mail ${about} nie został wysłany`,
  }).catch((error) => logError("returns.emailNote", error, returnId));

/** Creates and saves the refund document. Of two at the same time the first one stays. */
export async function createRefundDocument(
  storeReturn: StoredStoreReturn,
): Promise<void> {
  const order = await readOrderOf(storeReturn);
  const margin = { top: "15px", bottom: "15px", left: "15px", right: "15px" };
  const { filePath } = await createPdf(
    "refund-documents",
    refundDocumentHtml(getDocumentItems(storeReturn, order), "SHOP"),
    { landscape: true, margin },
  );
  await changeReturn(storeReturn.id, ({ refundDocument }) =>
    refundDocument ? {} : { refundDocument: { filePath } },
  );
}

/**
 * The lines of the document always add up to the refunded amount: the returned pairs at the price from the order, the
 * delivery when it is paid back, and the difference when an employee changed the amount.
 */
export function getDocumentItems(
  { refund }: Pick<StoredStoreReturn, "refund">,
  { lineItems }: Pick<StoredOrder, "lineItems">,
): RefundDocumentItem[] {
  if (!refund) return [];
  const { amount, delivery, lines } = refund;
  const pairs = lines.flatMap(({ lineItemId, quantity }) => {
    const line = lineItems.find(({ id }) => id === lineItemId);
    if (!line) return [];
    const { name, signature, size } = line.offer;
    return {
      name: `${name ?? signature}${size ? `, rozmiar ${size}` : ""}`,
      quantity,
      grosze: toGrosze(line.price.amount) * quantity,
    };
  });
  const products = pairs.reduce((sum, { grosze }) => sum + grosze, 0);
  const extra = [
    { name: "Dostawa", grosze: delivery },
    { name: "Zmiana kwoty zwrotu", grosze: amount - products - delivery },
  ];
  return [
    ...pairs,
    ...extra
      .filter(({ grosze }) => grosze !== 0)
      .map((line) => ({ ...line, quantity: 1 })),
  ].map(({ grosze, ...line }) => ({ ...line, value: pln(grosze).amount }));
}

/** Tells the customer about the money and saves when. */
export async function sendRefundEmail(
  storeReturn: StoredStoreReturn,
): Promise<void> {
  const { id, refund } = storeReturn;
  if (!refund) return;
  const { products, delivery, amount, changeReason } = refund;
  const email = {
    ...buildReturnEmail(storeReturn, await readOrderOf(storeReturn)),
    products,
    delivery,
    total: amount,
  };
  if (changeReason && amount < products + delivery) {
    await sendLoweredRefundEmail({ ...email, changeReason });
  } else {
    await sendRefundedEmail(email);
  }
  await changeReturn(id, () => ({
    refundEmailSentAt: new Date().toISOString(),
  }));
}
