import { isValidBankAccount } from "@/modules/returns/bank-account";
import { suggestRefund } from "@/modules/returns/refund-amount";
import type {
  CustomerOrder,
  CustomerReason,
  SubmitReturn,
} from "@/modules/returns/schemas";

// The rules of the return form that run in the browser. They only help the customer: every one of them is checked again
// on the server, and the server alone decides about the amount.

/** What the customer chose for one order line. */
export type Selection = {
  quantity: number | null;
  reason: CustomerReason | null;
};
/** Keyed by `lineItemId`. A line that is not in it is not returned. */
export type Selections = Record<string, Selection>;

export type FormValues = {
  selections: Selections;
  note: string;
  /** As typed, with spaces. */
  account: string;
  owner: string;
};

/** The only product of an order is ticked from the start, and so is its pair when there is just one. */
export function initialSelections(order: CustomerOrder): Selections {
  const [only] = order.items;
  if (order.items.length !== 1 || !only || only.available === 0) return {};
  return {
    [only.lineItemId]: {
      quantity: only.available === 1 ? 1 : null,
      reason: null,
    },
  };
}

export type RefundPreview = {
  products: number;
  delivery: number;
  total: number;
};

/**
 * What the summary shows, in grosze. The delivery is added when the whole order goes back, also when the rest of it was
 * reported before (mockup D). Pairs whose code expired or whose return was rejected do not come back, so they do not
 * count as "the rest".
 */
export function previewRefund(
  order: CustomerOrder,
  selections: Selections,
): RefundPreview {
  const quantityOf = (lineItemId: string) =>
    selections[lineItemId]?.quantity ?? 0;
  const chosen = order.items.map(({ lineItemId }) => ({
    lineItemId,
    quantity: quantityOf(lineItemId),
  }));
  const { products } = suggestRefund(order.items, chosen, order.delivery);
  const whole =
    products > 0 &&
    order.items.every(
      ({ lineItemId, available, reported }) =>
        quantityOf(lineItemId) === available &&
        !reported.some(
          ({ state }) => state === "EXPIRED" || state === "REJECTED",
        ),
    );
  const delivery = whole ? order.delivery : 0;
  return { products, delivery, total: products + delivery };
}

// --- The account number (cash on delivery) ---

/** At most 26 digits. A leading "PL", spaces and dashes are dropped, like the server does. */
export const accountDigits = (value: string): string =>
  value
    .replace(/^\s*PL/i, "")
    .replace(/\D/g, "")
    .slice(0, 26);

/** "61 1090 1014 0000 0712 1981 2874". */
export const groupAccount = (digits: string): string =>
  digits.length <= 2
    ? digits
    : `${digits.slice(0, 2)} ${digits.slice(2).replace(/(.{4})(?=.)/g, "$1 ")}`;

/** Groups the digits while the customer types and keeps the cursor next to the same digit. */
export function formatAccountInput(
  typed: string,
  cursor: number,
): { value: string; cursor: number } {
  const digitsBefore = accountDigits(typed.slice(0, cursor)).length;
  const value = groupAccount(accountDigits(typed));
  let position = 0;
  let seen = 0;
  while (seen < digitsBefore && position < value.length) {
    if (/\d/.test(value.charAt(position))) seen += 1;
    position += 1;
  }
  return { value, cursor: position };
}

export const ACCOUNT_WRONG =
  "Ten numer jest błędny. Sprawdź, czy nie ma literówki.";

/** The message under the account field, or null when the number is correct. */
export function getAccountError(digits: string): string | null {
  if (digits.length === 0) return "Wpisz numer konta.";
  if (digits.length < 26) {
    return `Numer jest za krótki: ma ${digits.length} z 26 cyfr.`;
  }
  return isValidBankAccount(digits) ? null : ACCOUNT_WRONG;
}

// --- Checking the form before it is sent ---

/** Keys of `FormErrors`. A line has two: the number of pairs and the reason. */
export const NONE_CHOSEN = "none";
export const ACCOUNT = "account";
export const OWNER = "owner";
export const quantityKey = (lineItemId: string) => `quantity:${lineItemId}`;
export const reasonKey = (lineItemId: string) => `reason:${lineItemId}`;

/** Key to the text shown under the field. Empty when everything is right. */
export type FormErrors = Record<string, string>;

export function validateForm(
  order: CustomerOrder,
  { selections, account, owner }: FormValues,
): FormErrors {
  const errors: FormErrors = {};
  const chosen = order.items.filter(
    ({ lineItemId, available }) => available > 0 && selections[lineItemId],
  );
  if (chosen.length === 0)
    errors[NONE_CHOSEN] = "Zaznacz buty, które zwracasz.";
  for (const { lineItemId } of chosen) {
    const selection = selections[lineItemId];
    if (!selection?.quantity) {
      errors[quantityKey(lineItemId)] = "Wybierz liczbę par.";
    }
    if (!selection?.reason) {
      errors[reasonKey(lineItemId)] = "Wybierz jedną odpowiedź.";
    }
  }
  if (order.cashOnDelivery) {
    const accountError = getAccountError(accountDigits(account));
    if (accountError) errors[ACCOUNT] = accountError;
    if (owner.trim().length < 3) {
      errors[OWNER] = "Wpisz imię i nazwisko właściciela konta.";
    }
  }
  return errors;
}

/**
 * What goes to the server: the lines, the numbers of pairs and the reasons, never an amount. The account only for cash
 * on delivery.
 */
export function buildSubmitInput(
  order: CustomerOrder,
  { selections, note, account, owner }: FormValues,
): SubmitReturn {
  const items = order.items.flatMap(({ lineItemId, available }) => {
    const selection = selections[lineItemId];
    return available > 0 && selection?.quantity && selection.reason
      ? [{ lineItemId, quantity: selection.quantity, reason: selection.reason }]
      : [];
  });
  const description = note.trim();
  return {
    orderId: order.id,
    items,
    ...(description && { description }),
    ...(order.cashOnDelivery && {
      bankAccount: { number: accountDigits(account), owner: owner.trim() },
    }),
  };
}

// --- The first step: the order number with the e-mail, or the e-mail alone ---

/** "k7m-px24" is "K7MPX24", like on the server. */
export const normalizeOrderNumber = (value: string): string =>
  value.toUpperCase().replace(/[^A-Z0-9]/g, "");

export const EMAIL_INCOMPLETE =
  "Ten adres jest niepełny. Sprawdź końcówkę, na przykład .pl albo .com.";

/** A mistake the customer can fix before anything is sent. The server decides about the rest. */
export function checkAccessFields(
  byNumber: boolean,
  orderNumber: string,
  email: string,
): { number?: string; email?: string } {
  const errors: { number?: string; email?: string } = {};
  const typed = email.trim();
  if (!typed) errors.email = "Wpisz e-mail.";
  else if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(typed)) {
    errors.email = EMAIL_INCOMPLETE;
  }
  if (byNumber) {
    const number = normalizeOrderNumber(orderNumber);
    if (!number) errors.number = "Wpisz numer zamówienia.";
    else if (number.length !== 7) {
      errors.number = "Numer zamówienia ma 7 znaków.";
    }
  }
  return errors;
}
