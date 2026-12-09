import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { Offer } from "@/firebase/schemas/offersSchemas";
import {
  addPercentToPrice,
  appendPriceHistoryForChangedChannels,
  buildInitialPriceHistory,
  formatPriceRangeLabel,
  getDiscountInfo,
  getLowestPrice30dReference,
  getMedian,
  getOfferPriceForDTC,
  getPriceRangesForFiltering,
  isProductPriceInRange,
  moneyValueToMicros,
  parsePriceRangeKey,
  priceRangeToKey,
  roundToPsychologicalPrice,
} from "@/helpers/prices";
import { listingProduct } from "../../fixtures/listing";

const NOW = new Date("2026-12-09T12:00:00Z");
const daysAgo = (n: number) =>
  new Date(NOW.getTime() - n * 86_400_000).toISOString();

describe("klucze i etykiety przedziałów cenowych", () => {
  it("round-trip z Infinity", () => {
    const range = { from: 150.01, to: Infinity };
    expect(priceRangeToKey(range)).toBe("150.01-Infinity");
    expect(parsePriceRangeKey("150.01-Infinity")).toEqual(range);
  });

  it("odrzuca śmieci", () => {
    expect(parsePriceRangeKey("abc-10")).toBeNull();
    expect(parsePriceRangeKey("10-xyz")).toBeNull();
  });

  it("etykiety", () => {
    expect(formatPriceRangeLabel({ from: 0, to: 99 })).toBe("Do 99 zł");
    expect(formatPriceRangeLabel({ from: 100, to: Infinity })).toBe("Od 100 zł");
    expect(formatPriceRangeLabel({ from: 100, to: 200 })).toBe("100 - 200 zł");
  });
});

describe("getDiscountInfo", () => {
  it("promocja od 5% w dół względem ceny referencyjnej", () => {
    expect(getDiscountInfo(80, 100)).toEqual({ oldPrice: 100, newPrice: 80, percent: 20 });
    expect(getDiscountInfo(95, 100)?.percent).toBe(5);
  });

  it("brak promocji poniżej progu 5%, bez referencji lub z nieprawidłową ceną", () => {
    expect(getDiscountInfo(95.01, 100)).toBeNull();
    expect(getDiscountInfo(100, null)).toBeNull();
    expect(getDiscountInfo(50, 0)).toBeNull();
    expect(getDiscountInfo(Number.NaN, 100)).toBeNull();
  });
});

describe("getLowestPrice30dReference", () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(NOW);
  });
  afterEach(() => vi.useRealTimers());

  const offer = (
    history: { price: string; date: string }[] | undefined,
    initial = "300.00",
  ): Pick<Offer, "sellingPrices" | "initialSellingPrices" | "priceHistory"> => ({
    sellingPrices: { DTC: "100.00" },
    initialSellingPrices: { DTC: initial },
    priceHistory: history ? { DTC: history } : undefined,
  });

  it("wyklucza bieżącą (ostatnią) cenę, bierze minimum z poprzednich", () => {
    const o = offer([
      { price: "200.00", date: daysAgo(20) },
      { price: "150.00", date: daysAgo(10) },
      { price: "100.00", date: daysAgo(1) },
    ]);
    expect(getLowestPrice30dReference(o)).toBe(150);
  });

  it("uwzględnia ostatnią cenę sprzed okna 30 dni (obowiązywała na jego początku)", () => {
    const o = offer([
      { price: "120.00", date: daysAgo(60) },
      { price: "250.00", date: daysAgo(40) },
      { price: "300.00", date: daysAgo(5) },
      { price: "100.00", date: daysAgo(1) },
    ]);
    expect(getLowestPrice30dReference(o)).toBe(250);
  });

  it("bez historii wraca do ceny początkowej", () => {
    expect(getLowestPrice30dReference(offer(undefined, "299.00"))).toBe(299);
    expect(getLowestPrice30dReference(offer([{ price: "100.00", date: daysAgo(1) }], "299.00"))).toBe(299);
  });

  it("brak historii i ceny początkowej to null", () => {
    expect(getLowestPrice30dReference(offer(undefined, ""))).toBeNull();
  });
});

describe("historia cen", () => {
  it("buildInitialPriceHistory zapisuje tylko kanały z ceną", () => {
    expect(buildInitialPriceHistory({ DTC: "99.00" }, "2026-12-09T00:00:00.000Z")).toEqual({
      DTC: [{ price: "99.00", date: "2026-12-09T00:00:00.000Z" }],
    });
  });

  it("append dopisuje wpis tylko dla zmienionych kanałów", () => {
    const now = "2026-12-09T00:00:00.000Z";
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
    expect(result?.DTC?.map((e) => e.price)).toEqual(["100.00", "90.00"]);
    expect(result?.AL1).toHaveLength(1);
  });

  it("brak zmian lub brak nowych cen zwraca undefined", () => {
    const current = { sellingPrices: { DTC: "100.00" }, priceHistory: {} };
    expect(appendPriceHistoryForChangedChannels(current, { DTC: "100.00" })).toBeUndefined();
    expect(appendPriceHistoryForChangedChannels(current, undefined)).toBeUndefined();
  });

  it("przycina wpisy starsze niż 35 dni, zostawiając ostatni sprzed okna", () => {
    const now = "2026-12-09T00:00:00.000Z";
    const old = (n: number) => new Date(Date.parse(now) - n * 86_400_000).toISOString();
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

describe("arytmetyka cen", () => {
  it("addPercentToPrice zaokrągla do groszy bez artefaktów float", () => {
    expect(addPercentToPrice("100.00", 23)).toBe("123.00");
    expect(addPercentToPrice("1.005", 0)).toBe("1.01");
    expect(addPercentToPrice("abc", 10)).toBe("abc");
  });

  it("getMedian dla parzystej i nieparzystej liczby elementów", () => {
    expect(getMedian([5, 1, 3])).toBe(3);
    expect(getMedian([4, 1, 3, 2])).toBe(2.5);
  });

  it("roundToPsychologicalPrice", () => {
    expect(roundToPsychologicalPrice(101)).toBe(99.99);
    expect(roundToPsychologicalPrice(103)).toBe(104.99);
  });

  it("moneyValueToMicros", () => {
    expect(moneyValueToMicros("12.34")).toBe("12340000");
    expect(moneyValueToMicros("12.3")).toBe("12300000");
    expect(moneyValueToMicros("7")).toBe("7000000");
    expect(() => moneyValueToMicros("x.y")).toThrow();
  });

  it("getOfferPriceForDTC: DTC, a przy braku AL1", () => {
    expect(getOfferPriceForDTC({ DTC: "10.00", AL1: "12.00" })).toBe("10.00");
    expect(getOfferPriceForDTC({ AL1: "12.00" })).toBe("12.00");
    expect(getOfferPriceForDTC({})).toBeNull();
  });
});

describe("przedziały cenowe filtrów", () => {
  it("brak przedziałów gdy rozstęp cen < 10 zł lub wszystkie ceny równe", () => {
    expect(getPriceRangesForFiltering([100, 100])).toBeNull();
    expect(getPriceRangesForFiltering([100, 105])).toBeNull();
  });

  it("trzy przedziały pokrywające całość bez luk", () => {
    const ranges = getPriceRangesForFiltering([50, 100, 150, 200, 300]);
    expect(ranges).toHaveLength(3);
    expect(ranges![0].from).toBe(0);
    expect(ranges![2].to).toBe(Infinity);
    expect(ranges![1].from).toBeCloseTo(ranges![0].to + 0.01);
    expect(ranges![2].from).toBeCloseTo(ranges![1].to + 0.01);
  });

  it("isProductPriceInRange sprawdza ceny tekstowe", () => {
    const product = listingProduct({ price: "99.99" });
    expect(isProductPriceInRange(product, [{ from: 0, to: 99.99 }])).toBe(true);
    expect(isProductPriceInRange(product, [{ from: 100, to: Infinity }])).toBe(false);
  });
});
