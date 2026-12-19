import { describe, expect, it } from "vitest";
import {
  buildSubmitInput,
  checkAccessFields,
  formatAccountInput,
  previewRefund,
  type Selections,
  validateForm,
} from "@/modules/returns/components/store/form-logic";
import {
  type CustomerOrder,
  type StoredStoreReturn,
  SubmitReturnSchema,
} from "@/modules/returns/schemas";
import { toCustomerOrder } from "@/modules/returns/server/customer-view";
import { buildMockupReturns } from "../../../fixtures/returns";

const NOW = new Date("2026-12-11T12:00:00.000Z");
const { orders, returns } = buildMockupReturns(NOW);

/** The order as the form gets it, with the returns of the mockup data that `change` leaves in. */
function viewOf(
  number: string,
  change: (all: StoredStoreReturn[]) => StoredStoreReturn[] = (all) => all,
): CustomerOrder {
  const order = orders.find((candidate) => candidate.number === number)!;
  const own = returns.filter(({ orderId }) => orderId === order.id);
  return toCustomerOrder(order, change(own), NOW);
}

const pick = (...ids: string[]): Selections =>
  Object.fromEntries(
    ids.map((id) => [id, { quantity: 1, reason: "TOO_SMALL" as const }]),
  );

describe("the summary of the return form", () => {
  it("shows the delivery only when the whole order goes back, also when the rest was reported before", () => {
    const delivery = (view: CustomerOrder, ...ids: string[]) =>
      previewRefund(view, pick(...ids)).delivery;

    // Nothing reported: one of two products is a part, both are the whole.
    const fresh = viewOf("S7PAR56", () => []);
    expect(delivery(fresh, "s1")).toBe(0);
    expect(delivery(fresh, "s1", "s2")).toBe(999);

    // The other product was paid back, or is reported and on its way: this one is the rest.
    const paidBack = viewOf("S7PAR56", (all) =>
      all.filter(({ id }) => id.endsWith("-1")),
    );
    expect(delivery(paidBack, "s2")).toBe(999);
    const onItsWay = viewOf("S7PAR56", (all) =>
      all.filter(({ id }) => id.endsWith("-2")),
    );
    expect(delivery(onItsWay, "s1")).toBe(999);

    // A rejected return does not come back, so what is left is only a part.
    const rejected = viewOf("S7PAR56", (all) =>
      all
        .filter(({ id }) => id.endsWith("-2"))
        .map(
          (storeReturn): StoredStoreReturn => ({
            ...storeReturn,
            status: "REJECTED",
            problem: null,
            rejection: {
              reason: "OTHER",
              message: "Test",
              at: NOW.toISOString(),
            },
          }),
        ),
    );
    expect(delivery(rejected, "s1")).toBe(0);
    expect(previewRefund(rejected, pick("s1")).total).toBe(2499);
  });
});

describe("sending the return form", () => {
  it("accepts every reason, also none, and sends only line ids, pairs and reasons", () => {
    const order = viewOf("E3MUL78", () => []);
    const values = {
      selections: {
        e1: { quantity: 1, reason: "NONE" as const },
        e2: { quantity: 2, reason: "TOO_LARGE" as const },
      },
      note: "  ",
      account: "",
      owner: order.customerName,
    };

    expect(validateForm(order, values)).toEqual({});
    const input = buildSubmitInput(order, values);
    expect(input).toEqual({
      orderId: order.id,
      items: [
        { lineItemId: "e1", quantity: 1, reason: "NONE" },
        { lineItemId: "e2", quantity: 2, reason: "TOO_LARGE" },
      ],
    });
    expect(SubmitReturnSchema.safeParse(input).success).toBe(true);
  });

  it("asks for the shoes, the number of pairs and the reason before anything is sent", () => {
    const order = viewOf("E3MUL78", () => []);
    const base = { note: "", account: "", owner: order.customerName };

    expect(
      Object.keys(validateForm(order, { ...base, selections: {} })),
    ).toEqual(["none"]);
    const errors = validateForm(order, {
      ...base,
      selections: { e2: { quantity: null, reason: null } },
    });
    expect(Object.keys(errors).sort()).toEqual(["quantity:e2", "reason:e2"]);
  });

  it("needs a correct account number and an owner only for cash on delivery", () => {
    const cod = viewOf("Y4CQD89", () => []);
    const values = {
      selections: pick("y1"),
      note: "",
      owner: "Tomasz Zieliński",
    };
    const check = (account: string, owner = values.owner) =>
      validateForm(cod, { ...values, account, owner });

    expect(check("").account).toBe("Wpisz numer konta.");
    expect(check("46 9999 0000").account).toMatch(/za krótki/);
    expect(check("46999900000000123456789021").account).toMatch(/błędny/);
    expect(
      check("PL 46 9999 0000 0000 1234 5678 9012", "A").owner,
    ).toBeDefined();
    expect(check("PL 46 9999 0000 0000 1234 5678 9012")).toEqual({});
    expect(
      buildSubmitInput(cod, {
        ...values,
        account: "PL 46 9999 0000 0000 1234 5678 9012",
      }).bankAccount,
    ).toEqual({
      number: "46999900000000123456789012",
      owner: "Tomasz Zieliński",
    });

    // A paid order never sends an account, even when somebody typed one.
    const paid = viewOf("E3MUL78", () => []);
    const sent = buildSubmitInput(paid, {
      selections: pick("e1"),
      note: "",
      account: "46999900000000123456789012",
      owner: "Ktoś",
    });
    expect(sent.bankAccount).toBeUndefined();
  });

  it("groups the account while typing and keeps the cursor beside the same digit", () => {
    expect(formatAccountInput("4699990", 7)).toEqual({
      value: "46 9999 0",
      cursor: 9,
    });
    // A digit typed in the middle: the cursor stays after it, not at the end.
    expect(formatAccountInput("46 59999 0", 4)).toEqual({
      value: "46 5999 90",
      cursor: 4,
    });
    expect(formatAccountInput("a1b2c3", 6).value).toBe("12 3");
  });
});

describe("the first step of the return form", () => {
  it("names the field that has to be fixed and ignores the case of the number", () => {
    expect(checkAccessFields(true, "k7m-px2", "kate@example")).toEqual({
      number: "Numer zamówienia ma 7 znaków.",
      email:
        "Ten adres jest niepełny. Sprawdź końcówkę, na przykład .pl albo .com.",
    });
    expect(checkAccessFields(true, "k7m-px24", " Kate@Example.com ")).toEqual(
      {},
    );
    expect(checkAccessFields(false, "", "kate@example.com")).toEqual({});
  });
});
