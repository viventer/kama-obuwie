import { describe, expect, it } from "vitest";
import { generateOrderNumber, isValidSKU } from "@/server-actions/helpers";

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

describe("isValidSKU", () => {
  it("accepts 4 base32 characters and rejects other alphabets, lengths and lower case", () => {
    const inputs = [
      "AB3C",
      "6GY9",
      "AB0C",
      "AB1C",
      "ABOC",
      "ABC",
      "ABCDE",
      "ab3c",
    ];
    expect(Object.fromEntries(inputs.map((s) => [s, isValidSKU(s)]))).toEqual({
      AB3C: true,
      "6GY9": true,
      AB0C: false,
      AB1C: false,
      ABOC: false,
      ABC: false,
      ABCDE: false,
      ab3c: false,
    });
  });
});
