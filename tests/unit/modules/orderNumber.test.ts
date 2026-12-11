import { describe, expect, it } from "vitest";
import { generateOrderNumber } from "@/modules/orders/orderNumber";

describe("generateOrderNumber", () => {
  it("has 6 base32 characters (no O, 0, 1, I) and a final digit marking the channel", () => {
    const numbers = {
      AL1: generateOrderNumber("AL1"),
      AL2: generateOrderNumber("AL2"),
      POS: generateOrderNumber("POS"),
      DTC: generateOrderNumber("DTC"),
    };
    const shape = /^[23456789ABCDEFGHJKLMNPQRSTUVWXYZ]{6}[1-4]$/;
    expect(
      Object.fromEntries(
        Object.entries(numbers).map(([k, v]) => [k, shape.test(v)]),
      ),
    ).toEqual({
      AL1: true,
      AL2: true,
      POS: true,
      DTC: true,
    });
    expect(
      Object.fromEntries(
        Object.entries(numbers).map(([k, v]) => [k, v.slice(-1)]),
      ),
    ).toEqual({
      AL1: "1",
      AL2: "2",
      POS: "3",
      DTC: "4",
    });
  });
});
