import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { Offer } from "@/firebase/schemas/offersSchemas";
import {
  addPercentToPrice,
  appendPriceHistoryForChangedChannels,
  getDiscountInfo,
  getLowestPrice30dReference,
  getOfferPriceForDTC,
  moneyValueToMicros,
} from "@/helpers/prices";

const NOW = new Date("2026-12-09T12:00:00Z");
const daysAgo = (n: number) =>
  new Date(NOW.getTime() - n * 86_400_000).toISOString();

describe("getLowestPrice30dReference (Omnibus: lowest price of the last 30 days)", () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(NOW);
  });
  afterEach(() => vi.useRealTimers());

  const offer = (
    history: { price: string; date: string }[] | undefined,
    initial = "300.00",
  ): Pick<
    Offer,
    "sellingPrices" | "initialSellingPrices" | "priceHistory"
  > => ({
    sellingPrices: { DTC: "100.00" },
    initialSellingPrices: { DTC: initial },
    priceHistory: history ? { DTC: history } : undefined,
  });

  it("excludes the current (last) price and takes the minimum of the previous ones", () => {
    const o = offer([
      { price: "200.00", date: daysAgo(20) },
      { price: "150.00", date: daysAgo(10) },
      { price: "100.00", date: daysAgo(1) },
    ]);
    expect(getLowestPrice30dReference(o)).toBe(150);
  });

  it("counts the last price from before the window (it was valid at its start)", () => {
    const o = offer([
      { price: "120.00", date: daysAgo(60) },
      { price: "250.00", date: daysAgo(40) },
      { price: "300.00", date: daysAgo(5) },
      { price: "100.00", date: daysAgo(1) },
    ]);
    expect(getLowestPrice30dReference(o)).toBe(250);
  });

  it("falls back to the initial price without history, null without both", () => {
    expect({
      noHistory: getLowestPrice30dReference(offer(undefined, "299.00")),
      onlyCurrent: getLowestPrice30dReference(
        offer([{ price: "100.00", date: daysAgo(1) }], "299.00"),
      ),
      nothing: getLowestPrice30dReference(offer(undefined, "")),
    }).toEqual({ noHistory: 299, onlyCurrent: 299, nothing: null });
  });
});

describe("getDiscountInfo", () => {
  it("shows a promotion from 5% below the reference price", () => {
    expect({
      twenty: getDiscountInfo(80, 100),
      boundary: getDiscountInfo(95, 100)?.percent,
      belowThreshold: getDiscountInfo(95.01, 100),
      noReference: getDiscountInfo(100, null),
      zeroReference: getDiscountInfo(50, 0),
    }).toEqual({
      twenty: { oldPrice: 100, newPrice: 80, percent: 20 },
      boundary: 5,
      belowThreshold: null,
      noReference: null,
      zeroReference: null,
    });
  });
});

describe("appendPriceHistoryForChangedChannels", () => {
  const now = "2026-12-09T00:00:00.000Z";

  it("appends an entry only for channels whose price changed", () => {
    const result = appendPriceHistoryForChangedChannels(
      {
        sellingPrices: { DTC: "100.00", AL1: "110.00" },
        priceHistory: {
          DTC: [{ price: "100.00", date: "2026-12-01T00:00:00.000Z" }],
          AL1: [{ price: "110.00", date: "2026-12-01T00:00:00.000Z" }],
        },
      },
      { DTC: "90.00", AL1: "110.00" },
      now,
    );
    expect({
      DTC: result?.DTC?.map((e) => e.price),
      AL1: result?.AL1?.map((e) => e.price),
    }).toEqual({ DTC: ["100.00", "90.00"], AL1: ["110.00"] });
  });

  it("trims entries older than 35 days, keeping the last one from before the window", () => {
    const old = (n: number) =>
      new Date(Date.parse(now) - n * 86_400_000).toISOString();
    const result = appendPriceHistoryForChangedChannels(
      {
        sellingPrices: { DTC: "100.00" },
        priceHistory: {
          DTC: [
            { price: "1.00", date: old(90) },
            { price: "2.00", date: old(50) },
            { price: "3.00", date: old(10) },
          ],
        },
      },
      { DTC: "4.00" },
      now,
    );
    expect(result?.DTC?.map((e) => e.price)).toEqual(["2.00", "3.00", "4.00"]);
  });
});

describe("getOfferPriceForDTC", () => {
  it("uses DTC and falls back to AL1 stock", () => {
    expect({
      both: getOfferPriceForDTC({ DTC: "10.00", AL1: "12.00" }),
      onlyAl1: getOfferPriceForDTC({ AL1: "12.00" }),
      none: getOfferPriceForDTC({}),
    }).toEqual({ both: "10.00", onlyAl1: "12.00", none: null });
  });
});

describe("moneyValueToMicros", () => {
  it("converts to Google Merchant Center micros and rejects garbage", () => {
    expect({
      full: moneyValueToMicros("12.34"),
      oneDecimal: moneyValueToMicros("12.3"),
      integer: moneyValueToMicros("7"),
    }).toEqual({
      full: "12340000",
      oneDecimal: "12300000",
      integer: "7000000",
    });
    expect(() => moneyValueToMicros("x.y")).toThrow();
  });
});

describe("addPercentToPrice", () => {
  it("rounds to grosze without float artifacts and leaves garbage untouched", () => {
    expect({
      vat: addPercentToPrice("100.00", 23),
      rounding: addPercentToPrice("1.005", 0),
      garbage: addPercentToPrice("abc", 10),
    }).toEqual({ vat: "123.00", rounding: "1.01", garbage: "abc" });
  });
});
