import "server-only";

import { randomUUID } from "node:crypto";
import {
  findPaidTransaction,
  getRefunds,
  type P24Refund,
  refundTransaction,
} from "@/integrations/p24/refund";
import { formatZloty } from "@/lib/money";
import type { StoredOrder } from "@/modules/orders/schemas";
import { getReservedRefund } from "@/modules/orders/store-refund";
import { AppError, logError } from "@/server/errors";
import type { HistoryActor, StoredStoreReturn, StoreReturn } from "../schemas";
import { changeReturn, type ReturnChange } from "./return-document";

// The refund of a store return at P24: sending it, reading its result and what each result does to the return. The rules
// on attempts are in `refund.ts`.

type Refund = NonNullable<StoreReturn["refund"]>;
type Attempt = Refund["attempts"][number];
export type P24Payment = { p24OrderId: number; sessionId: string };

/** P24 may show a refund late, so for this long a missing one means "not known yet". */
export const LATE_MS = 60 * 60 * 1000;

const NO_PAYMENT =
  "Zamówienie nie ma zakończonej wpłaty w Przelewy24, więc nie ma czego zwrócić.";
const UNREADABLE =
  "Nie udało się odczytać danych z Przelewy24. Nic się nie zmieniło. Spróbuj ponownie za chwilę albo sprawdź wpłatę w panelu Przelewy24.";
const REFUSED = "Przelewy24 odrzuciło zwrot.";

export const createAttempt = (): Attempt => ({
  requestId: randomUUID(),
  refundsUuid: randomUUID().replaceAll("-", ""),
  startedAt: new Date().toISOString(),
  result: "SENT",
});

const readP24 = <T>(
  read: Promise<T>,
  operation: string,
  id: string,
): Promise<T> =>
  read.catch((error) => {
    logError(operation, error, id);
    throw new AppError("EXTERNAL", UNREADABLE);
  });

/** The payment that can be paid back: completed and not the second one for the same order. */
export const getPaidSession = ({ P24Transactions }: StoredOrder) =>
  P24Transactions?.find(
    ({ status, isRedundant }) => status === "COMPLETED" && !isRedundant,
  );

/**
 * The payment at P24. CONFLICT when there is none, EXTERNAL when P24 cannot be read. For a new approval a payment that
 * P24 calls returned is accepted only after another refund of this order: without one somebody paid it back by hand.
 */
export async function requirePayment(
  order: StoredOrder,
  newReturnId?: string,
): Promise<P24Payment> {
  const session = getPaidSession(order);
  if (!session) throw new AppError("CONFLICT", NO_PAYMENT);
  const { sessionId, amount } = session;
  const paid = await readP24(
    findPaidTransaction(sessionId, amount),
    "returns.refund.lookup",
    order.id,
  );
  if (
    !paid ||
    (paid.returned &&
      newReturnId &&
      getReservedRefund(order.refund, newReturnId) === 0)
  ) {
    throw new AppError("CONFLICT", NO_PAYMENT);
  }
  return { p24OrderId: paid.p24OrderId, sessionId };
}

/** Every refund P24 lists for the payment. EXTERNAL when P24 cannot be read. */
export const readRefunds = (
  { p24OrderId }: P24Payment,
  returnId: string,
): Promise<P24Refund[]> =>
  readP24(getRefunds(p24OrderId), "returns.refund.list", returnId);

/**
 * What we learned about one attempt. `unknown`: no answer to the request. `missing`: P24 answered, and no attempt of
 * ours is done, waiting or rejected there.
 */
export type RefundNews = {
  kind: P24Refund["state"] | "unknown" | "missing";
  requestId: string;
  /** In Polish, only for `rejected`. */
  refusal?: string;
};

/** The news in the list of P24. "done" of any attempt wins, then "waiting". "rejected" counts only for the newest. */
export function findNews(refund: Refund, listed: P24Refund[]): RefundNews[] {
  const inState = (state: P24Refund["state"]): RefundNews[] =>
    refund.attempts
      .filter(({ requestId }) =>
        listed.some(
          (item) => item.requestId === requestId && item.state === state,
        ),
      )
      .map(({ requestId }) => ({ kind: state, requestId }));

  const done = inState("done");
  if (done.length > 0) return done;
  const waiting = inState("waiting");
  if (waiting.length > 0) return waiting;
  const newest = refund.attempts.at(-1);
  if (!newest) return [];
  const { requestId, result } = newest;
  const isRejected =
    result === "REJECTED" ||
    inState("rejected").some((news) => news.requestId === requestId);
  return [{ kind: isRejected ? "rejected" : "missing", requestId }];
}

type Effect = {
  fields: ReturnChange;
  /** For the history. */
  text: string;
  /** A person has to look: the money did something else than the return says. */
  isAlarm?: boolean;
};

/** What the news changes in the return as it is now, or null for nothing. */
function getEffect(
  { refund }: StoredStoreReturn,
  { kind, requestId, refusal }: RefundNews,
  now: Date,
): Effect | null {
  const attempt = refund?.attempts.find((item) => item.requestId === requestId);
  if (!refund || !attempt) return null;
  const isNewest = attempt === refund.attempts.at(-1);
  const amount = formatZloty(refund.amount / 100);
  const withResult = (result: Attempt["result"]) =>
    refund.attempts.map((item) =>
      item === attempt ? { ...item, result } : item,
    );

  if (refund.status === "DONE") {
    if (kind === "done" && attempt.result !== "DONE") {
      return {
        fields: { refund: { ...refund, attempts: withResult("DONE") } },
        text: `Uwaga: Przelewy24 potwierdziło jeszcze jeden zwrot tej wpłaty (${amount}). Klient mógł dostać pieniądze dwa razy. Sprawdź to w panelu Przelewy24.`,
        isAlarm: true,
      };
    }
    if (kind === "rejected" && attempt.result === "DONE") {
      return {
        fields: { refund: { ...refund, attempts: withResult("REJECTED") } },
        text: "Uwaga: Przelewy24 odrzuciło zwrot, który był oznaczony jako wykonany. Sprawdź w panelu Przelewy24, czy klient dostał pieniądze.",
        isAlarm: true,
      };
    }
    return null;
  }

  if (kind === "done") {
    return {
      fields: {
        status: "DONE",
        problem: null,
        refund: {
          ...refund,
          status: "DONE",
          refusal: undefined,
          refundedAt: now.toISOString(),
          attempts: withResult("DONE"),
        },
      },
      text: `Przelewy24 potwierdziło zwrot wpłaty: ${amount}`,
    };
  }

  if (kind === "waiting") {
    if (refund.status === "PENDING") return null;
    return {
      fields: {
        status: "REFUND_PENDING",
        problem: null,
        refund: {
          ...refund,
          status: "PENDING",
          refusal: undefined,
          attempts: withResult("SENT"),
        },
      },
      text: "Przelewy24 ma ten zwrot wpłaty, czekamy na potwierdzenie",
    };
  }

  // The rest is about the money of the last request only.
  if (!isNewest) return null;

  if (kind === "unknown") {
    if (refund.status !== "PENDING" || attempt.result !== "SENT") return null;
    return {
      fields: {
        status: "NEEDS_CHECK",
        problem: "REFUND_UNKNOWN",
        refund: { ...refund, status: "UNKNOWN" },
      },
      text: "Przelewy24 nie podało wyniku zwrotu wpłaty",
    };
  }

  // A change within NEEDS_CHECK that keeps its problem is not a change of status.
  const refused =
    refund.status === "REFUSED"
      ? {}
      : ({ status: "NEEDS_CHECK", problem: "REFUND_REFUSED" } as const);
  if (kind === "rejected") {
    const isKnown = attempt.result === "REJECTED";
    if (isKnown && refund.status === "REFUSED") return null;
    const reason = refusal ?? (isKnown ? refund.refusal : null) ?? REFUSED;
    return {
      fields: {
        ...refused,
        refund: {
          ...refund,
          status: "REFUSED",
          refusal: reason,
          attempts: withResult("REJECTED"),
        },
      },
      text: `Wpłata nie została zwrócona. ${reason}`,
    };
  }

  const isLate = now.getTime() - Date.parse(attempt.startedAt) > LATE_MS;
  if (!isLate || refund.status === "REFUSED") return null;
  return {
    fields: {
      ...refused,
      refund: {
        ...refund,
        status: "REFUSED",
        attempts: withResult("UNCONFIRMED"),
      },
    },
    text: "Przelewy24 nie ma tego zwrotu wpłaty na swojej liście",
  };
}

/** Thrown out of the transaction, so nothing is written. */
class NothingNew extends Error {}

/**
 * Saves the news. Null when it changes nothing, e.g. for a repeated notification. `isPaid`: this very change ended the
 * return in DONE, so only its caller makes the document and sends the e-mail. `alarm` is a warning for the panel.
 */
export async function saveNews(
  returnId: string,
  news: RefundNews,
  by: HistoryActor,
): Promise<{
  saved: StoredStoreReturn;
  isPaid: boolean;
  alarm: string | null;
} | null> {
  // The text depends on the return read in the transaction. `changeReturn` reads `history` after `change`.
  const history = { by, text: "" };
  let isAlarm = false;
  let isPaid = false;
  try {
    const saved = await changeReturn(
      returnId,
      (current) => {
        const effect = getEffect(current, news, new Date());
        if (!effect) throw new NothingNew();
        history.text = effect.text;
        isAlarm = Boolean(effect.isAlarm);
        isPaid = effect.fields.status === "DONE";
        return effect.fields;
      },
      history,
    );
    if (isAlarm) {
      logError(
        "returns.refund.alarm",
        new Error(`P24 says "${news.kind}" about a refund that is DONE`),
        returnId,
      );
    }
    return { saved, isPaid, alarm: isAlarm ? history.text : null };
  } catch (error) {
    if (error instanceof NothingNew) return null;
    throw error;
  }
}

/**
 * Sends the newest attempt of a return that was just saved as REFUND_PENDING. Never throws: without an answer the result
 * is `unknown`. Empty when P24 took the request, because the result comes later.
 */
export async function sendRefund(
  { id, orderNumber, refund }: StoredStoreReturn,
  { p24OrderId, sessionId }: P24Payment,
): Promise<RefundNews[]> {
  const attempt = refund?.attempts.at(-1);
  if (!refund || !attempt) return [];
  const { requestId, refundsUuid } = attempt;
  const unknown: RefundNews[] = [{ kind: "unknown", requestId }];
  try {
    const result = await refundTransaction({
      p24OrderId,
      sessionId,
      amount: refund.amount,
      requestId,
      refundsUuid,
      description: `Zwrot ${orderNumber}`,
    });
    if (result.status === "accepted") return [];
    if (result.status === "refused") {
      console.warn(`P24 refused the refund of return ${id}: ${result.reason}`);
      const refusal = translateRefusal(result.reason);
      return [{ kind: "rejected", requestId, refusal }];
    }
    const news = findNews(refund, await getRefunds(p24OrderId));
    return news.some(({ kind }) => kind === "missing") ? unknown : news;
  } catch (error) {
    logError("returns.refund.send", error, id);
    return unknown;
  }
}

function translateRefusal(reason: string): string {
  if (/insufficient funds/i.test(reason))
    return "Za mało środków na koncie Przelewy24.";
  if (/exceeds available amount/i.test(reason))
    return "Kwota jest większa niż to, co zostało do zwrotu z tej wpłaty w Przelewy24.";
  if (/wrong status/i.test(reason))
    return "Stan tej wpłaty w Przelewy24 nie pozwala na zwrot.";
  if (/not found/i.test(reason)) return "Przelewy24 nie znalazło tej wpłaty.";
  return REFUSED;
}
