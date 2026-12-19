import { describe, expect, it } from "vitest";
import { toGrosze } from "@/lib/money";
import { getCardView } from "@/modules/returns/components/panel/card/card-view";
import {
  buildPairs,
  toReturnedLines,
} from "@/modules/returns/components/panel/card/pairs";
import { suggestRefund } from "@/modules/returns/refund-amount";
import type { ReturnCard, StoredStoreReturn } from "@/modules/returns/schemas";
import { buildMockupReturns } from "../../../fixtures/returns";

const NOW = new Date("2026-12-11T12:00:00.000Z");
const { orders, returns } = buildMockupReturns(NOW);

/** What `getReturnCard` reads, without the other returns of the order: enough for these returns. */
function cardOf(storeReturn: StoredStoreReturn): ReturnCard {
  const order = orders.find(({ id }) => id === storeReturn.orderId)!;
  return {
    return: storeReturn,
    order: {
      id: order.id,
      payment: order.paymentType === "COD" ? "COD" : "P24",
      delivery: toGrosze(order.delivery?.cost?.amount ?? "0"),
      maxRefund: toGrosze(order.summary.totalToPay.amount),
      deliveredAt: order.deliveredAt ?? null,
      sentAt: null,
    },
    daysLate: 0,
    lines: order.lineItems.map((line) => {
      const item = storeReturn.items.find(
        ({ lineItemId }) => lineItemId === line.id,
      );
      return {
        lineItemId: line.id,
        offerId: line.offer.id,
        name: line.offer.name ?? line.offer.signature,
        size: line.offer.size,
        thumbnail: line.offer.thumbnail,
        price: toGrosze(line.price.amount),
        ordered: line.quantity,
        declared: item?.quantity ?? 0,
        reason: item?.reason ?? null,
        refunded: 0,
        refundedAt: null,
      };
    }),
  };
}

const viewOf = (number: string, status?: StoredStoreReturn["status"]) => {
  const storeReturn = returns.find(
    (item) =>
      item.orderNumber === number && (!status || item.status === status),
  );
  if (!storeReturn) throw new Error(`No return ${number}`);
  return getCardView(cardOf(storeReturn), NOW);
};

describe("the card of a store return", () => {
  it("offers the way out that fits the problem, and nothing else", () => {
    const way = (number: string, status?: StoredStoreReturn["status"]) => {
      const { mode, recovery, canNewCode, needsParcelAtHand } = viewOf(
        number,
        status,
      );
      return { mode, ...recovery, canNewCode, needsParcelAtHand };
    };
    const none = { check: false, settleDone: false, settleNotDone: false };

    // P24 did not answer: look, say what the P24 panel shows, but never pay again.
    expect(way("T5GBN36")).toMatchObject({
      mode: "RESULT",
      check: true,
      settleDone: true,
      settleNotDone: true,
      retry: false,
    });
    // P24 refused: a try again, or "it went through after all". "Not paid" is only for a lost answer.
    expect(way("L5REF23")).toMatchObject({
      mode: "RESULT",
      check: false,
      settleDone: true,
      settleNotDone: false,
      retry: true,
    });
    // Waiting for P24: only a look.
    expect(way("C9RLY20")).toMatchObject({
      mode: "RESULT",
      check: true,
      settleDone: false,
      retry: false,
    });
    // Done, rejected: nothing to do about the money.
    expect(way("F6XPU88")).toMatchObject({
      mode: "RESULT",
      ...none,
      retry: false,
    });
    expect(way("P3ZKD71")).toMatchObject({
      mode: "REJECTED",
      ...none,
      retry: false,
    });
    // InPost gave no code, or the code expired: a new code first. The parcel may have come all the same.
    expect(way("J4SNE17")).toMatchObject({
      mode: "NEW_CODE",
      canNewCode: true,
      needsParcelAtHand: true,
    });
    expect(way("G7TVA28")).toMatchObject({
      mode: "NEW_CODE",
      canNewCode: true,
      needsParcelAtHand: true,
    });
  });

  it("asks for the parcel at hand only until InPost reports the delivery", () => {
    // A sent parcel: decisions need "Mam tę paczkę u siebie", a new code does not fit.
    expect(viewOf("M2KHT53")).toMatchObject({
      mode: "DECIDE",
      canApprove: true,
      canHold: true,
      canReject: true,
      canNewCode: false,
      needsParcelAtHand: true,
    });
    // A delivered one: no question. A held one can be approved or rejected, but not held again.
    expect(viewOf("K7MPX24", "DELIVERED")).toMatchObject({
      mode: "DECIDE",
      needsParcelAtHand: false,
    });
    expect(viewOf("N6CFB94")).toMatchObject({
      mode: "DECIDE",
      canApprove: true,
      canHold: false,
      canReject: true,
      needsParcelAtHand: false,
    });
  });
});

describe("the pairs of the card", () => {
  const cod = returns.find(({ orderNumber }) => orderNumber === "H9DQS64")!;

  it("a pair that does not go back on stock keeps the amount and only the stock changes", () => {
    const { lines, order } = cardOf(cod);
    const { open } = buildPairs(lines);
    expect(open).toHaveLength(2);
    expect(open.every(({ declared, arrived }) => declared && arrived)).toBe(
      true,
    );

    const damaged = open.map((pair, index) =>
      index === 1 ? { ...pair, restock: false } : pair,
    );
    expect(toReturnedLines(damaged)).toEqual([
      { lineItemId: "h1", quantity: 2, restock: 1 },
    ]);
    const amount = (pairs: typeof open) =>
      suggestRefund(lines, toReturnedLines(pairs), order.delivery).total;
    expect(amount(damaged)).toBe(amount(open));
  });

  it("a pair that did not come is not returned and lowers the amount", () => {
    const { lines, order } = cardOf(cod);
    const { open } = buildPairs(lines);
    const one = open.map((pair, index) =>
      index === 1 ? { ...pair, arrived: false } : pair,
    );
    expect(toReturnedLines(one)).toEqual([
      { lineItemId: "h1", quantity: 1, restock: 1 },
    ]);
    expect(
      suggestRefund(lines, toReturnedLines(one), order.delivery).total,
    ).toBe(8999);
  });
});
