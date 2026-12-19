import "server-only";

import type { P24RefundNotification } from "@/integrations/p24/refund";
import { formatZloty, toGrosze } from "@/lib/money";
import type { StoredOrder } from "@/modules/orders/schemas";
import { requireOrder } from "@/modules/orders/server/queries";
import { type Actor, authorize } from "@/server/auth/permissions";
import { AppError, logError } from "@/server/errors";
import { adminDB } from "@/server/firebase";
import { suggestRefund } from "../refund-amount";
import { getResultSteps } from "../result-steps";
import type {
  ApproveReturn,
  HistoryActor,
  RetryStep,
  ReturnOperationResult,
  SettleRefund,
  StoredStoreReturn,
  StoreReturn,
} from "../schemas";
import { CHANGED, requireDecidable } from "./decision";
import { getPricedLines } from "./order-lines";
import {
  createAttempt,
  findNews,
  getPaidSession,
  LATE_MS,
  type P24Payment,
  type RefundNews,
  readRefunds,
  requirePayment,
  saveNews,
  sendRefund,
} from "./p24-refund";
import { getPdfLink } from "./pdf";
import {
  createRefundDocument,
  finishRefund,
  readOrderOf,
  restoreStock,
  sendRefundEmail,
} from "./refund-steps";
import {
  changeReturn,
  RETURNS,
  readReturnsOfOrders,
  requireReturn,
  toHistoryActor,
} from "./return-document";

// Order of work: read what is needed (the P24 transaction too), then one `changeReturn` with `status` and `refund`
// together, which also reserves the refund in the order, then P24, then the rest. A second click or a second person gets
// CONFLICT from `changeReturn`. The document and the e-mail wait for the money (`getResultSteps`).
// Errors of every operation: NOT_FOUND, CONFLICT in a status that does not allow it. Steps that fail after the save are
// warnings. Leaving NEEDS_CHECK always sets `problem: null`.
//
// The order keeps its status after a full return and stays in the sales statistics (owner, 2026-12-19).
//
// Attempts at P24 (`refund.attempts`, newest last). A lost answer must never lead to a second payout:
// - "done" for ANY attempt ends in DONE, also from REFUND_REFUSED. "rejected" counts only for the newest attempt; for
//   an older one it changes nothing.
// - "Missing" in `getRefunds` within an hour of `startedAt` means "not known yet", never a refusal. Later the attempt is
//   UNCONFIRMED.
// - New ids only after the last attempt is REJECTED. After UNCONFIRMED the same `requestId`, `refundsUuid` and amount
//   are sent again with a new `startedAt`.
// - "exists" from `refundTransaction` means ask `getRefunds`, never pay.
//
// Stock, exactly once: `stockRestoreStartedAt` is set in the `changeReturn` that approves. Then one line at a time:
// `changeAvailability` with this line and `quantity` = `restock`, and its `stock[0]` saved before the next line. SAVED
// goes to `stockRestoredLineIds`, FAILED to `stockFailedLineIds`. MISSING and UNKNOWN go to neither, because a repeat
// does not help or could add the pairs twice; `getResultSteps` then asks to check the stock by hand. When every line
// with `restock` is SAVED, `stockRestoredAt` is set. A failure of Google or Allegro next to SAVED is only a warning.

/**
 * "Zatwierdź i zwróć". For a P24 order in DELIVERED or HELD (CREATED, SENT, EXPIRED and NO_CODE with `parcelAtHand`).
 * Saves the request ids, asks P24 for the refund, restores the stock whatever P24 answers. Ends in REFUND_PENDING, or
 * NEEDS_CHECK when P24 refused or did not answer.
 * The P24 order number is not kept in our order. Before any change it is read for the COMPLETED session that is not
 * redundant, so an order that cannot be paid back stays as it was.
 * Errors also: CONFLICT when the order has no such session or P24 says it is not "verified" ("Zamówienie nie ma
 * zakończonej wpłaty w Przelewy24, więc nie ma czego zwrócić."), when it is cash on delivery, or when the refunds exceed
 * the payment or the ordered pairs; EXTERNAL when P24 does not answer the lookup; INVALID for a wrong quantity or an
 * amount changed without `changeReason`.
 */
export async function approveReturn(
  actor: Actor,
  input: ApproveReturn,
): Promise<ReturnOperationResult> {
  authorize(actor, "panel.access");

  const { order, refund } = await prepareRefund(actor, input, "P24");
  const payment = await requirePayment(order, input.returnId);
  const by = await toHistoryActor(actor);
  const attempt = createAttempt();
  const approved = await approve(
    input,
    {
      ...refund,
      status: "PENDING",
      attempts: [attempt],
      refundsUuids: [attempt.refundsUuid],
    },
    by,
  );
  const sent = await payBack(approved, payment, by);
  const stock = await restoreStock(actor, approved, order, linesOf(approved));
  return {
    status: sent.status,
    warnings: [...sent.warnings, ...stock.warnings],
  };
}

/**
 * "Wpłata została zwrócona" for cash on delivery: the transfer was already made in the bank. Same input and checks as
 * `approveReturn`, but it ends at once in DONE with the stock, the document and the e-mail. CONFLICT for a P24 order.
 * The account number may be gone already when the parcel came long after the code expired.
 */
export async function confirmTransferRefund(
  actor: Actor,
  input: ApproveReturn,
): Promise<ReturnOperationResult> {
  authorize(actor, "panel.access");

  const { order, refund } = await prepareRefund(actor, input, "TRANSFER");
  const by = await toHistoryActor(actor);
  const approved = await approve(
    input,
    {
      ...refund,
      status: "DONE",
      attempts: [],
      refundsUuids: [],
      refundedAt: new Date().toISOString(),
    },
    by,
  );
  const stock = await restoreStock(actor, approved, order, linesOf(approved));
  const warnings = await finishRefund(approved, by);
  return {
    status: approved.status,
    warnings: [...stock.warnings, ...warnings],
  };
}

/**
 * "Sprawdź w Przelewy24", for REFUND_PENDING and NEEDS_CHECK with REFUND_UNKNOWN. Reads the refunds of the transaction
 * and finds ours by the `requestId` of every attempt: any done ends in DONE, any waiting in REFUND_PENDING, the newest
 * one rejected in REFUND_REFUSED (REJECTED). All missing: within an hour of `startedAt` nothing changes and a warning
 * says to check later, after that REFUND_REFUSED (UNCONFIRMED).
 * Errors also: EXTERNAL when P24 still does not answer; the return does not change.
 */
export async function checkRefund(
  actor: Actor,
  { returnId }: { returnId: string },
): Promise<ReturnOperationResult> {
  authorize(actor, "panel.access");

  const current = await requireReturn(returnId);
  const { refund } = current;
  if (!refund || (refund.status !== "PENDING" && refund.status !== "UNKNOWN")) {
    throw new AppError("CONFLICT", CHANGED);
  }
  const order = await requireOrder(actor, current.orderId);
  const payment = await requirePayment(order);
  const news = findNews(refund, await readRefunds(payment, returnId));
  const by = await toHistoryActor(actor);
  const { status, warnings } = await recordNews(current, news, by);
  const isStillMissing =
    news.some(({ kind }) => kind === "missing") && status === current.status;
  return {
    status,
    warnings: isStillMissing
      ? [
          "Przelewy24 nie pokazuje jeszcze tego zwrotu. Sprawdź ponownie, gdy minie godzina od zlecenia.",
        ]
      : warnings,
  };
}

/**
 * "Wpłata zwrócona" or "Wpłaty nie zwrócono" after a look at the P24 panel. The first is for REFUND_UNKNOWN and
 * REFUND_REFUSED and ends in DONE with the document and the e-mail. The second is only for REFUND_UNKNOWN and ends in
 * REFUND_REFUSED with the attempt UNCONFIRMED: a person can be wrong, so a retry keeps its ids.
 */
export async function settleRefund(
  actor: Actor,
  { returnId, refunded }: SettleRefund,
): Promise<ReturnOperationResult> {
  authorize(actor, "panel.access");

  const by = await toHistoryActor(actor);
  const settled = await changeReturn(
    returnId,
    ({ problem, refund }) => {
      const isAllowed =
        problem === "REFUND_UNKNOWN" ||
        (refunded && problem === "REFUND_REFUSED");
      if (!refund || !isAllowed) throw new AppError("CONFLICT", CHANGED);
      // What P24 refused stays REJECTED: then the money went out by hand, in its panel.
      const attempts = refund.attempts.map((attempt, index) =>
        index === refund.attempts.length - 1 && attempt.result !== "REJECTED"
          ? {
              ...attempt,
              result: refunded ? ("DONE" as const) : ("UNCONFIRMED" as const),
            }
          : attempt,
      );
      return refunded
        ? {
            status: "DONE",
            problem: null,
            refund: {
              ...refund,
              status: "DONE",
              refusal: undefined,
              refundedAt: new Date().toISOString(),
              attempts,
            },
          }
        : {
            status: "NEEDS_CHECK",
            problem: "REFUND_REFUSED",
            refund: { ...refund, status: "REFUSED", attempts },
          };
    },
    {
      by,
      text: refunded
        ? "Wpłata zwrócona, sprawdzone ręcznie w panelu Przelewy24"
        : "Wpłaty nie zwrócono, sprawdzone ręcznie w panelu Przelewy24",
    },
  );
  return {
    status: settled.status,
    warnings: refunded ? await finishRefund(settled, by) : [],
  };
}

/**
 * "Spróbuj ponownie", only for REFUND_REFUSED, for the approved amount. First reads the refunds at P24 for every attempt:
 * any done ends in DONE and any waiting in REFUND_PENDING, both without a new request. Otherwise new ids when the last
 * attempt is REJECTED or P24 lists it as rejected, else the same ids again (see "Attempts" above). Does not touch the
 * stock. Ends like `approveReturn`. Errors also: EXTERNAL when P24 cannot be read; nothing is sent or changed.
 */
export async function retryRefund(
  actor: Actor,
  { returnId }: { returnId: string },
): Promise<ReturnOperationResult> {
  authorize(actor, "panel.access");

  const current = await requireReturn(returnId);
  const { refund } = current;
  if (current.problem !== "REFUND_REFUSED" || !refund) {
    throw new AppError("CONFLICT", CHANGED);
  }
  const order = await requireOrder(actor, current.orderId);
  const payment = await requirePayment(order);
  const news = findNews(refund, await readRefunds(payment, returnId));
  const by = await toHistoryActor(actor);
  if (news.some(({ kind }) => kind === "done" || kind === "waiting")) {
    return recordNews(current, news, by);
  }

  const isRejected = news.some(({ kind }) => kind === "rejected");
  const requestId = refund.attempts.at(-1)?.requestId;
  const retried = await changeReturn(
    returnId,
    ({ problem, refund: latest }) => {
      const last = latest?.attempts.at(-1);
      // What P24 said is about the attempts read above.
      if (
        problem !== "REFUND_REFUSED" ||
        !latest ||
        !last ||
        last.requestId !== requestId
      ) {
        throw new AppError("CONFLICT", CHANGED);
      }
      const attempts = isRejected
        ? [
            ...latest.attempts.slice(0, -1),
            { ...last, result: "REJECTED" as const },
            createAttempt(),
          ]
        : [
            ...latest.attempts.slice(0, -1),
            {
              ...last,
              result: "SENT" as const,
              startedAt: new Date().toISOString(),
            },
          ];
      return {
        status: "REFUND_PENDING",
        problem: null,
        refund: {
          ...latest,
          status: "PENDING",
          refusal: undefined,
          attempts,
          refundsUuids: attempts.map(({ refundsUuid }) => refundsUuid),
        },
      };
    },
    {
      by,
      text: `Zwrot wpłaty zlecony ponownie: ${formatZloty(refund.amount / 100)}`,
    },
  );
  return payBack(retried, payment, by);
}

/**
 * "Ponów" at one step, only when `getResultSteps` says FAILED. Repeats this step alone, never the money. STOCK repeats
 * only `stockFailedLineIds`: the same `changeReturn` empties them and moves `stockRestoreStartedAt`, so a second click
 * gets CONFLICT. CHECK cannot be repeated.
 * Errors also: EXTERNAL when it failed again.
 */
export async function retryStep(
  actor: Actor,
  { returnId, step }: RetryStep,
): Promise<ReturnOperationResult> {
  authorize(actor, "panel.access");

  if (step === "STOCK") return retryStock(actor, returnId);

  const current = await requireReturn(returnId);
  const isDocument = step === "DOCUMENT";
  requireStep(current, isDocument ? "document" : "email", "FAILED");
  try {
    await (isDocument ? createRefundDocument : sendRefundEmail)(current);
  } catch (error) {
    logError(`returns.retryStep ${step}`, error, returnId);
    throw new AppError(
      "EXTERNAL",
      isDocument
        ? "Dokument zwrotu znowu nie powstał. Spróbuj ponownie za chwilę."
        : "E-mail znowu nie został wysłany. Spróbuj ponownie za chwilę.",
    );
  }
  return { status: current.status, warnings: [] };
}

async function retryStock(
  actor: Actor,
  returnId: string,
): Promise<ReturnOperationResult> {
  const { orderId } = await requireReturn(returnId);
  const order = await requireOrder(actor, orderId);
  let lineIds: string[] = [];
  const started = await changeReturn(
    returnId,
    (current) => {
      requireStep(current, "stock", "FAILED");
      lineIds = current.stockFailedLineIds ?? [];
      return {
        stockFailedLineIds: [],
        stockRestoreStartedAt: new Date().toISOString(),
      };
    },
    {
      by: await toHistoryActor(actor),
      text: "Ponowiono przywrócenie stanu magazynowego",
    },
  );
  const { warnings, hasFailed } = await restoreStock(
    actor,
    started,
    order,
    lineIds,
  );
  if (hasFailed) throw new AppError("EXTERNAL", warnings.join(" "));
  return { status: started.status, warnings };
}

function requireStep(
  storeReturn: StoredStoreReturn,
  step: "stock" | "document" | "email",
  state: "FAILED" | "CHECK",
): void {
  if (getResultSteps(storeReturn, new Date())?.[step] !== state) {
    throw new AppError("CONFLICT", CHANGED);
  }
}

/**
 * "Sprawdzone" next to the stock, only when `getResultSteps` says CHECK: an employee looked at the stock and corrected it
 * by hand when needed. Sets `stockRestoredAt` and adds who did it to the history. Changes no stock. The status stays.
 */
export async function confirmStockChecked(
  actor: Actor,
  { returnId }: { returnId: string },
): Promise<ReturnOperationResult> {
  authorize(actor, "panel.access");

  const { status } = await changeReturn(
    returnId,
    (current) => {
      requireStep(current, "stock", "CHECK");
      return { stockRestoredAt: new Date().toISOString() };
    },
    {
      by: await toHistoryActor(actor),
      text: "Stan magazynowy sprawdzony ręcznie",
    },
  );
  return { status, warnings: [] };
}

/** "Pobierz" at the document: a signed link. Errors: NOT_FOUND when there is no document yet. */
export async function getReturnDocumentLink(
  actor: Actor,
  { returnId }: { returnId: string },
): Promise<string> {
  authorize(actor, "panel.access");

  const { refundDocument } = await requireReturn(returnId);
  if (!refundDocument) {
    throw new AppError("NOT_FOUND", "Ten zwrot nie ma jeszcze dokumentu.");
  }
  return getPdfLink(refundDocument.filePath);
}

/**
 * The P24 notification about a refund, after its signature was checked. No access check: P24 has no session. Finds the
 * return by `refundsUuid` in `refund.refundsUuids`, compares the amount and the session. Done for any attempt ends in
 * DONE (document, e-mail). Rejected for the newest attempt ends in REFUND_REFUSED, for an older one changes nothing.
 * A repeated one changes nothing. After DONE, a "rejected" of the attempt that was paid, or a "done" of another attempt
 * (a second payout), does not change the status: it is logged as an error and recorded in the history.
 * "ignored": not ours or it does not match, do not repeat. Throws when it could not be saved; the route then asks P24
 * to come back.
 */
export async function confirmRefund({
  refundsUuid,
  sessionId,
  amount,
  state,
}: P24RefundNotification): Promise<"done" | "ignored"> {
  const { docs } = await adminDB
    .collection(RETURNS)
    .where("refund.refundsUuids", "array-contains", refundsUuid)
    .limit(1)
    .get();
  const [doc] = docs;
  if (!doc) return "ignored";
  const storeReturn: StoredStoreReturn = {
    ...(doc.data() as StoreReturn),
    id: doc.id,
  };
  const { refund } = storeReturn;
  const attempt = refund?.attempts.find(
    (item) => item.refundsUuid === refundsUuid,
  );
  const order = await readOrderOf(storeReturn);
  if (
    !attempt ||
    refund?.amount !== amount ||
    getPaidSession(order)?.sessionId !== sessionId
  ) {
    return "ignored";
  }
  const { requestId } = attempt;
  await recordNews(storeReturn, [{ kind: state, requestId }], {
    kind: "SYSTEM",
  });
  return "done";
}

/**
 * Private, for the job: `checkRefund` for every return in REFUND_PENDING for over an hour. One that P24 does not answer
 * about stays as it is.
 */
export async function checkPendingRefunds(actor: Actor): Promise<void> {
  authorize(actor, "panel.access");

  const { docs } = await adminDB
    .collection(RETURNS)
    .where("status", "==", "REFUND_PENDING")
    .get();
  for (const doc of docs) {
    const { statusChangedAt } = doc.data() as StoreReturn;
    if (Date.now() - Date.parse(statusChangedAt) <= LATE_MS) continue;
    await checkRefund(actor, { returnId: doc.id }).catch((error) =>
      logError("returns.checkPendingRefunds", error, doc.id),
    );
  }
}

type Refund = NonNullable<StoreReturn["refund"]>;

/** Checks what an employee approves and counts the refund. The limits of the order are checked when it is saved. */
async function prepareRefund(
  actor: Actor,
  { returnId, parcelAtHand, lines, amount, changeReason }: ApproveReturn,
  method: Refund["method"],
): Promise<{
  order: StoredOrder;
  refund: Pick<
    Refund,
    "method" | "amount" | "products" | "delivery" | "changeReason" | "lines"
  >;
}> {
  const storeReturn = await requireReturn(returnId);
  requireDecidable(storeReturn, parcelAtHand);
  const [order, returns] = await Promise.all([
    requireOrder(actor, storeReturn.orderId),
    readReturnsOfOrders([storeReturn.orderId]),
  ]);
  if ((order.paymentType === "COD") !== (method === "TRANSFER")) {
    throw new AppError(
      "CONFLICT",
      method === "P24"
        ? "To zamówienie było za pobraniem. Zrób przelew w banku i kliknij „Wpłata została zwrócona”."
        : "To zamówienie zostało opłacone w Przelewy24, a nie za pobraniem.",
    );
  }

  const priced = getPricedLines(order, returns, returnId);
  const isWrong = lines.some(({ lineItemId, quantity, restock }) => {
    const line = priced.find((item) => item.lineItemId === lineItemId);
    return !line || quantity > line.ordered || restock > quantity;
  });
  if (isWrong) {
    throw new AppError(
      "INVALID",
      "Zwracane produkty nie pasują do zamówienia.",
    );
  }
  const { products, delivery, total } = suggestRefund(
    priced,
    lines,
    toGrosze(order.delivery?.cost?.amount ?? "0"),
  );
  const isChanged = amount !== total;
  if (isChanged && !changeReason) {
    throw new AppError(
      "INVALID",
      `Podpowiedziana kwota to ${formatZloty(total / 100)}. Odśwież stronę albo wpisz powód zmiany kwoty.`,
    );
  }
  return {
    order,
    refund: {
      method,
      amount,
      products,
      delivery,
      ...(isChanged && { changeReason }),
      lines,
    },
  };
}

/** Saves the approval and reserves the refund in the order. From here on a second click is refused. */
function approve(
  { returnId, parcelAtHand }: ApproveReturn,
  refund: Refund,
  by: HistoryActor,
): Promise<StoredStoreReturn> {
  const isDone = refund.status === "DONE";
  const amount = formatZloty(refund.amount / 100);
  return changeReturn(
    returnId,
    (current) => {
      requireDecidable(current, parcelAtHand);
      return {
        status: isDone ? "DONE" : "REFUND_PENDING",
        problem: null,
        refund,
        stockRestoreStartedAt: new Date().toISOString(),
      };
    },
    {
      by,
      text: isDone
        ? `Zwrot zatwierdzony, przelew zrobiony: ${amount}`
        : `Zwrot zatwierdzony: ${amount}`,
    },
  );
}

const linesOf = ({ refund }: StoredStoreReturn): string[] =>
  refund?.lines.map(({ lineItemId }) => lineItemId) ?? [];

/** Asks P24 for the money of a return just saved as REFUND_PENDING. Never throws: the stock has to follow. */
async function payBack(
  storeReturn: StoredStoreReturn,
  payment: P24Payment,
  by: HistoryActor,
): Promise<ReturnOperationResult> {
  const news = await sendRefund(storeReturn, payment);
  try {
    return await recordNews(storeReturn, news, by);
  } catch (error) {
    // The return stays in REFUND_PENDING, and the job asks P24 about it in an hour.
    logError("returns.refund.saveResult", error, storeReturn.id);
    return {
      status: storeReturn.status,
      warnings: [
        "Zwrot wpłaty został zlecony, ale jego wynik się nie zapisał. Sprawdź go później w karcie zwrotu.",
      ],
    };
  }
}

/** Saves what P24 said. The change that ends in DONE also makes the document and sends the e-mail, so it happens once. */
async function recordNews(
  before: StoredStoreReturn,
  news: RefundNews[],
  by: HistoryActor,
): Promise<ReturnOperationResult> {
  let status = before.status;
  const warnings: string[] = [];
  for (const item of news) {
    const result = await saveNews(before.id, item, by);
    if (!result) {
      status = (await requireReturn(before.id)).status;
      continue;
    }
    const { saved, isPaid, alarm } = result;
    status = saved.status;
    if (alarm) warnings.push(alarm);
    if (isPaid) warnings.push(...(await finishRefund(saved, by)));
    else if (saved.problem === "REFUND_UNKNOWN") {
      warnings.push(
        "Przelewy24 nie podało wyniku. Nie wiemy, czy klient dostał pieniądze. Nie zwracaj tej wpłaty drugi raz, najpierw sprawdź.",
      );
    } else if (saved.problem === "REFUND_REFUSED" && saved.refund?.refusal) {
      warnings.push(`Wpłata nie została zwrócona. ${saved.refund.refusal}`);
    }
  }
  return { status, warnings };
}
