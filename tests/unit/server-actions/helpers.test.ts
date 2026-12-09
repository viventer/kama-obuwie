import { describe, expect, it, vi } from "vitest";
import { generateOrderNumber, isValidSKU } from "@/server-actions/helpers";

const CHANNEL_DIGIT = { AL1: "1", AL2: "2", POS: "3", DTC: "4" } as const;

describe("generateOrderNumber", () => {
  it("numer ma 7 znaków z alfabetu base32 bez O, 0, 1, I", () => {
    expect(generateOrderNumber("DTC")).toMatch(
      /^[23456789ABCDEFGHJKLMNPQRSTUVWXYZ]{6}[1-4]$/,
    );
  });

  it("ostatni znak oznacza kanał sprzedaży", () => {
    for (const [channel, digit] of Object.entries(CHANNEL_DIGIT)) {
      expect(
        generateOrderNumber(channel as keyof typeof CHANNEL_DIGIT).endsWith(digit),
      ).toBe(true);
    }
  });

  it("jest deterministyczny przy zamrożonym czasie i losowości", () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-12-09T12:00:00Z"));
    vi.spyOn(Math, "random").mockReturnValue(0);
    try {
      const first = generateOrderNumber("AL1");
      expect(generateOrderNumber("AL1")).toBe(first);
      expect(first.slice(3)).toBe("2221");
    } finally {
      vi.restoreAllMocks();
      vi.useRealTimers();
    }
  });
});

describe("isValidSKU", () => {
  it("akceptuje 4 znaki z alfabetu base32 (w tym 8 i 9)", () => {
    expect(isValidSKU("AB3C")).toBe(true);
    expect(isValidSKU("6GY9")).toBe(true);
  });

  it("odrzuca zły alfabet, długość i małe litery", () => {
    expect(isValidSKU("AB0C")).toBe(false);
    expect(isValidSKU("AB1C")).toBe(false);
    expect(isValidSKU("ABOC")).toBe(false);
    expect(isValidSKU("ABC")).toBe(false);
    expect(isValidSKU("ABCDE")).toBe(false);
    expect(isValidSKU("ab3c")).toBe(false);
  });
});
