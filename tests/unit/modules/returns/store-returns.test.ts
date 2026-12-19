import { describe, expect, it } from "vitest";
import type { StoreRefund } from "@/modules/orders/schemas";
import {
  getReservedRefund,
  withStoreRefund,
} from "@/modules/orders/store-refund";
import {
  isValidBankAccount,
  normalizeBankAccount,
} from "@/modules/returns/bank-account";
import { getOrderRefusal } from "@/modules/returns/eligibility";
import { suggestRefund } from "@/modules/returns/refund-amount";
import { getResultSteps } from "@/modules/returns/result-steps";
import type { StoreReturn } from "@/modules/returns/schemas";
import { canChangeStatus, type ReturnState } from "@/modules/returns/status";
import { buildMockupReturns } from "../../../fixtures/returns";

const NOW = new Date("2026-12-11T12:00:00.000Z");
const { orders, returns } = buildMockupReturns(NOW);
const orderOf = (number: string) =>
  orders.find((order) => order.number === number)!;

describe("status of a store return", () => {
  const change = (from: ReturnState, to: ReturnState) =>
    canChangeStatus(from, to);

  it("a refund cannot be started twice and a closed return does not open again", () => {
    expect(change({ status: "DELIVERED" }, { status: "REFUND_PENDING" })).toBe(
      true,
    );
    for (const status of ["REFUND_PENDING", "DONE", "REJECTED"] as const) {
      expect(change({ status }, { status: "REFUND_PENDING" })).toBe(false);
      expect(change({ status }, { status: "HELD" })).toBe(false);
    }
  });

  it("the way out of NEEDS_CHECK depends on the problem", () => {
    const from = (problem: ReturnState["problem"]): ReturnState => ({
      status: "NEEDS_CHECK",
      problem,
    });
    expect(change(from("NO_CODE"), { status: "CREATED" })).toBe(true);
    // "Mam tę paczkę u siebie".
    expect(change(from("NO_CODE"), { status: "REFUND_PENDING" })).toBe(true);
    // Not known whether the money went out: first check, then pay.
    expect(change(from("REFUND_UNKNOWN"), from("REFUND_REFUSED"))).toBe(true);
    expect(change(from("REFUND_REFUSED"), { status: "REFUND_PENDING" })).toBe(
      true,
    );
    // P24 confirmed an earlier attempt after all.
    expect(change(from("REFUND_REFUSED"), { status: "DONE" })).toBe(true);
    expect(change(from("REFUND_REFUSED"), { status: "REJECTED" })).toBe(false);
    expect(
      change({ status: "REFUND_PENDING" }, { status: "NEEDS_CHECK" }),
    ).toBe(false);
  });

  it("a parcel that arrives after the code expired can be tracked and decided", () => {
    for (const status of [
      "SENT",
      "DELIVERED",
      "REFUND_PENDING",
      "DONE",
      "HELD",
      "REJECTED",
    ] as const) {
      expect(change({ status: "EXPIRED" }, { status })).toBe(true);
    }
  });
});

it("only a known failure of our stock can be repeated, an interrupted one is checked by hand", () => {
  const approved = returns.find(
    ({ orderNumber }) => orderNumber === "F6XPU88",
  )!;
  const stockAfter = (minutes: number, fields: Partial<StoreReturn>) =>
    getResultSteps(
      {
        ...approved,
        stockFailedLineIds: undefined,
        stockRestoreStartedAt: NOW.toISOString(),
        ...fields,
      },
      new Date(NOW.getTime() + minutes * 60_000),
    )?.stock;
  expect({
    running: stockAfter(1, {}),
    interrupted: stockAfter(10, {}),
    failed: stockAfter(1, { stockFailedLineIds: ["F6XPU88-1"] }),
    restored: stockAfter(10, { stockRestoredAt: NOW.toISOString() }),
  }).toEqual({
    running: "WAITING",
    interrupted: "CHECK",
    failed: "FAILED",
    restored: "OK",
  });
});

it("a bank account needs 26 digits and the right checksum", () => {
  const valid = "46999900000000123456789012";
  expect(
    isValidBankAccount(
      normalizeBankAccount("PL 46 9999 0000 0000 1234 5678 9012"),
    ),
  ).toBe(true);
  expect(isValidBankAccount(valid.replace("1234", "1243"))).toBe(false);
  expect(isValidBankAccount(valid.slice(1))).toBe(false);
  expect(isValidBankAccount("")).toBe(false);
});

it("the delivery is paid back with the last pair of the order, not with a part", () => {
  const line = (lineItemId: string, refunded: number) => ({
    lineItemId,
    price: 4499,
    ordered: 1,
    refunded,
  });
  const a = { lineItemId: "a", quantity: 1 };
  expect(suggestRefund([line("a", 0), line("b", 0)], [a], 999).total).toBe(
    4499,
  );
  expect(suggestRefund([line("a", 0), line("b", 1)], [a], 999).total).toBe(
    5498,
  );
});

describe("refund of an order with several store returns", () => {
  const order = orderOf("E3MUL78");
  const entry = (
    status: StoreRefund["status"],
    id: string,
    quantity: number,
    amount: number,
  ): StoreRefund => ({
    status,
    amount,
    delivery: 0,
    lines: [{ id, quantity }],
  });

  it("counts only money that was paid back", () => {
    const first = withStoreRefund(order, "r1", entry("DONE", "e1", 1, 12999));
    expect(first).toMatchObject({
      type: "PARTIAL",
      amount: { amount: "129.99" },
    });

    const pending = withStoreRefund(
      { ...order, refund: first },
      "r2",
      entry("PENDING", "e2", 2, 8998),
    );
    expect(pending).toMatchObject({
      type: "PARTIAL",
      amount: { amount: "129.99" },
    });
    expect(getReservedRefund(pending)).toBe(21997);

    const all = withStoreRefund(
      { ...order, refund: pending },
      "r2",
      entry("DONE", "e2", 2, 8998),
    );
    expect(all).toMatchObject({ type: "FULL", amount: { amount: "219.97" } });
  });

  it("a refused refund does not mark the order and frees its amount", () => {
    const refund = withStoreRefund(
      order,
      "r1",
      entry("REFUSED", "e1", 1, 12999),
    );
    expect(refund.type).toBe("NONE");
    expect(getReservedRefund(refund)).toBe(0);
  });
});

it("an order can be returned up to 60 days after the delivery and no pair twice", () => {
  const refusalOf = (number: string) => {
    const order = orderOf(number);
    return getOrderRefusal(
      order,
      returns.filter(({ orderId }) => orderId === order.id),
      "2026-12-11",
    );
  };
  expect({
    late: refusalOf("N2LAT56"),
    tooLate: refusalOf("V5NDK74"),
    notSent: refusalOf("W6JYL44"),
    cancelled: refusalOf("X7CAN33"),
    partlyReported: refusalOf("K7MPX24"),
    rejected: refusalOf("P3ZKD71"),
    expired: refusalOf("G7TVA28"),
  }).toEqual({
    late: null,
    tooLate: "TOO_LATE",
    notSent: "NOT_SENT",
    cancelled: "CANCELLED",
    partlyReported: null,
    rejected: "ALL_REPORTED",
    expired: "ALL_REPORTED",
  });
  const order = orderOf("N2LAT56");
  const deliveredAt = (days: number) => ({
    ...order,
    deliveredAt: new Date(NOW.getTime() - days * 86_400_000).toISOString(),
  });
  expect(getOrderRefusal(deliveredAt(60), [], "2026-12-11")).toBeNull();
  expect(getOrderRefusal(deliveredAt(61), [], "2026-12-11")).toBe("TOO_LATE");
});
