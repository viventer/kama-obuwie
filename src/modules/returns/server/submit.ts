import "server-only";

import { getPolandDateString } from "@/lib/datetime";
import type { StoredOrder } from "@/modules/orders/schemas";
import { AppError, logError } from "@/server/errors";
import { adminDB } from "@/server/firebase";
import { countReported, getOrderRefusal } from "../eligibility";
import {
  type OrderRefusal,
  type StoredStoreReturn,
  type StoreReturn,
  StoreReturnSchema,
  type SubmitReturn,
} from "../schemas";
import { toCustomerReturn } from "./customer-view";
import {
  buildReturnEmail,
  sendReturnCreatedEmail,
  sendReturnWithoutCodeEmail,
} from "./emails";
import { changeReturn, RETURNS } from "./return-document";
import { readSession } from "./session";
import { issueCode } from "./shipment";

const CONTACT = "Napisz do nas: kontakt@kama-obuwie.pl.";

const REFUSALS: Record<OrderRefusal, string> = {
  NOT_SENT: `To zamówienie nie zostało jeszcze wysłane. ${CONTACT}`,
  CANCELLED: `To zamówienie jest anulowane. ${CONTACT}`,
  TOO_LATE: `Nie udało się utworzyć zwrotu. ${CONTACT}`,
  ALL_REPORTED: `Wszystkie buty z tego zamówienia są już zgłoszone. ${CONTACT}`,
};

/**
 * "Potwierdzam zwrot". Called by a store guest without an access check: the order must be in their session. First saves
 * the return in NEEDS_CHECK with NO_CODE, so a crash later leaves something to repeat, then asks InPost for the code and
 * sends the confirmation. After the save the customer always gets a success.
 * Guarantees: no pair is reported twice, also by two requests at once.
 * Errors: UNAUTHORIZED without a session, NOT_FOUND for an order outside it, CONFLICT for shoes already reported or an
 * order that cannot be returned, INVALID for a wrong quantity or account.
 */
export async function submitReturn(
  input: SubmitReturn,
): Promise<{ returnId: string }> {
  const session = await readSession();
  if (!session) {
    throw new AppError(
      "UNAUTHORIZED",
      "Sesja wygasła. Potwierdź zamówienie jeszcze raz.",
    );
  }
  if (!session.orderIds.includes(input.orderId)) {
    throw new AppError("NOT_FOUND", "Nie ma takiego zamówienia.");
  }
  const { storeReturn, order, earlier } = await saveReturn(
    input,
    session.email,
  );

  const issued = await issueCode(storeReturn).catch((error) => {
    logError("returns.submit.code", error, storeReturn.id);
    return { issued: false, storeReturn };
  });
  try {
    await sendConfirmation(issued, order, earlier);
  } catch (error) {
    logError("returns.submit.email", error, storeReturn.id);
    // The law requires this confirmation, so the employee has to know that the customer does not have it.
    await changeReturn(storeReturn.id, () => ({}), {
      by: { kind: "SYSTEM" },
      text: "Nie udało się wysłać klientowi e-maila z potwierdzeniem zgłoszenia.",
    }).catch((e) => logError("returns.submit.history", e, storeReturn.id));
  }
  return { returnId: storeReturn.id };
}

/** `earlier`: the returns of the order without the new one. */
type SavedReturn = {
  storeReturn: StoredStoreReturn;
  order: StoredOrder;
  earlier: StoredStoreReturn[];
};

/** The checks and the save in one transaction, which also locks the list of returns of the order. */
async function saveReturn(
  input: SubmitReturn,
  email: string,
): Promise<SavedReturn> {
  const orderRef = adminDB.collection("orders").doc(input.orderId);
  const returns = adminDB.collection(RETURNS);
  const ref = returns.doc();

  return adminDB.runTransaction(async (transaction) => {
    const [orderDoc, returnDocs] = await Promise.all([
      transaction.get(orderRef),
      transaction.get(returns.where("orderId", "==", input.orderId)),
    ]);
    if (!orderDoc.exists) {
      throw new AppError("NOT_FOUND", "Nie ma takiego zamówienia.");
    }
    const order = { ...orderDoc.data(), id: orderDoc.id } as StoredOrder;
    const earlier = returnDocs.docs.map((doc) => ({
      ...(doc.data() as StoreReturn),
      id: doc.id,
    }));
    const now = new Date();
    checkReturn(input, order, earlier, now);

    const { buyer } = order;
    const at = now.toISOString();
    const saved = StoreReturnSchema.parse({
      orderId: order.id,
      orderNumber: order.number ?? order.id,
      customer: {
        email,
        name:
          [buyer.firstName, buyer.lastName].filter(Boolean).join(" ") ||
          buyer.companyName ||
          email,
        phoneNumber: buyer.phoneNumber,
      },
      items: input.items,
      ...(input.description && { description: input.description }),
      status: "NEEDS_CHECK",
      problem: "NO_CODE",
      statusChangedAt: at,
      createdAt: at,
      history: [
        {
          at,
          by: { kind: "CUSTOMER" },
          status: "NEEDS_CHECK",
          text: "Zwrot zgłoszony",
        },
      ],
      inpost: [],
      ...(input.bankAccount && { bankAccount: input.bankAccount }),
    } satisfies StoreReturn);
    transaction.create(ref, saved);
    return { storeReturn: { ...saved, id: ref.id }, order, earlier };
  });
}

function checkReturn(
  { items, bankAccount }: SubmitReturn,
  order: StoredOrder,
  earlier: StoredStoreReturn[],
  now: Date,
): void {
  const refusal = getOrderRefusal(order, earlier, getPolandDateString(now));
  if (refusal) throw new AppError("CONFLICT", REFUSALS[refusal]);

  const reported = countReported(earlier);
  for (const { lineItemId, quantity } of items) {
    const ordered =
      order.lineItems.find(({ id }) => id === lineItemId)?.quantity ?? 0;
    if (quantity > ordered) {
      throw new AppError(
        "INVALID",
        "Nie można zwrócić więcej par, niż było w zamówieniu.",
      );
    }
    if (quantity > ordered - (reported.get(lineItemId) ?? 0)) {
      throw new AppError(
        "CONFLICT",
        `Te buty są już zgłoszone do zwrotu. ${CONTACT}`,
      );
    }
  }

  const cashOnDelivery = order.paymentType === "COD";
  if (cashOnDelivery && !bankAccount) {
    throw new AppError(
      "INVALID",
      "Podaj numer konta, na które mamy zwrócić pieniądze.",
    );
  }
  if (!cashOnDelivery && bankAccount) {
    throw new AppError(
      "INVALID",
      "Za to zamówienie zwracamy wpłatę przez Przelewy24, bez numeru konta.",
    );
  }
}

async function sendConfirmation(
  { issued, storeReturn }: Awaited<ReturnType<typeof issueCode>>,
  order: StoredOrder,
  earlier: StoredStoreReturn[],
): Promise<void> {
  // The same amounts as on the screen with the code.
  const { products, delivery } = toCustomerReturn(
    storeReturn,
    order,
    earlier,
    new Date(),
  );
  const email = {
    ...buildReturnEmail(storeReturn, order),
    products,
    delivery,
    total: products + delivery,
    submittedAt: storeReturn.createdAt,
  };
  const parcel = issued ? storeReturn.inpost.at(-1) : undefined;
  await (parcel
    ? sendReturnCreatedEmail({
        ...email,
        code: parcel.code,
        codeExpiresAt: parcel.expiresAt,
      })
    : sendReturnWithoutCodeEmail(email));
}
