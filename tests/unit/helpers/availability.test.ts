import { describe, expect, it } from "vitest";
import {
  orderByProductAvailability,
  resolveSingleAvailabilityKey,
} from "@/helpers/availability";
import { listingProduct } from "../../fixtures/listing";

describe("resolveSingleAvailabilityKey", () => {
  it("jedyny klucz wygrywa", () => {
    expect(resolveSingleAvailabilityKey({ X: 1 })).toBe("X");
  });

  it("przy wielu kluczach preferuje '0'", () => {
    expect(resolveSingleAvailabilityKey({ A: 1, "0": 2 })).toBe("0");
  });

  it("bez '0' bierze pierwszy, bez danych wraca do '0'", () => {
    expect(resolveSingleAvailabilityKey({ A: 1, B: 2 })).toBe("A");
    expect(resolveSingleAvailabilityKey(null)).toBe("0");
    expect(resolveSingleAvailabilityKey({})).toBe("0");
  });
});

describe("orderByProductAvailability", () => {
  it("produkt z mniejszą liczbą wyprzedanych rozmiarów idzie wcześniej", () => {
    const full = listingProduct({ id: "full", availability: { "38": 2, "39": 1 } });
    const gaps = listingProduct({ id: "gaps", availability: { "38": 0, "39": 1 } });
    expect([gaps, full].sort(orderByProductAvailability).map((p) => p.id)).toEqual([
      "full",
      "gaps",
    ]);
  });
});
