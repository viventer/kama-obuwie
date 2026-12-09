import { describe, expect, it } from "vitest";
import {
  calculateShippingDate,
  calculateShippingDays,
  getShippingInfo,
} from "@/helpers/store";

// Daty lokalne (new Date(y, m, d, h, min)); funkcje używają getDay()/getHours() lokalnie,
// więc testy nie zależą od strefy czasowej maszyny.
// Grudzień 2026: 7 pon, 8 wt, 9 śr, 10 czw, 11 pt, 12 sob, 13 ndz.
const at = (day: number, hour: number, minute = 0) =>
  new Date(2026, 11, day, hour, minute);

describe("calculateShippingDays", () => {
  it("pon-śr: do 13:00 włącznie 1 dzień, po 13:00 2 dni", () => {
    expect(calculateShippingDays(at(8, 10))).toBe(1);
    expect(calculateShippingDays(at(8, 13, 0))).toBe(1);
    expect(calculateShippingDays(at(8, 13, 1))).toBe(2);
  });

  it("czwartek po 13:00 przesuwa na poniedziałek (4 dni)", () => {
    expect(calculateShippingDays(at(10, 12))).toBe(1);
    expect(calculateShippingDays(at(10, 14))).toBe(4);
  });

  it("piątek zawsze 3 dni, sobota zależnie od 8:00, niedziela 2 dni", () => {
    expect(calculateShippingDays(at(11, 9))).toBe(3);
    expect(calculateShippingDays(at(12, 8, 0))).toBe(2);
    expect(calculateShippingDays(at(12, 8, 1))).toBe(3);
    expect(calculateShippingDays(at(13, 12))).toBe(2);
  });

  it("święto w dniu zamówienia daje 3 dni", () => {
    // 2026-12-25 to piątek, ale święto; 2026-12-26 sobota, święto
    expect(calculateShippingDays(new Date(2026, 11, 25, 9))).toBe(3);
  });

  it("święto w okresie dostawy wydłuża termin o dzień", () => {
    // środa 2026-12-23 przed 13:00: baza 1 dzień -> czwartek 24 (nie święto) = 1
    expect(calculateShippingDays(new Date(2026, 11, 23, 9))).toBe(1);
    // czwartek 2026-04-30 przed 13:00: baza 1 dzień -> piątek 1 maja (święto) => 2
    expect(calculateShippingDays(new Date(2026, 3, 30, 9))).toBe(2);
    // BUG?: czwartek 2026-12-24 przed 13:00: święta 25 i 26 grudnia wydłużają do 3 dni,
    // co daje datę wysyłki w niedzielę 27 grudnia (niedziela nie jest traktowana jako dzień wolny w pętli).
    expect(calculateShippingDays(new Date(2026, 11, 24, 9))).toBe(3);
    expect(calculateShippingDate(new Date(2026, 11, 24, 9)).getDay()).toBe(0);
  });

  it("uwzględnia święta ruchome (Poniedziałek Wielkanocny 2026-04-06)", () => {
    // sobota 2026-04-04 po 8:00: baza 3 dni (nd 5, pon 6 święto, wt 7) -> +1
    expect(calculateShippingDays(new Date(2026, 3, 4, 10))).toBe(4);
  });
});

describe("calculateShippingDate / getShippingInfo", () => {
  it("data wysyłki = data zamówienia + liczba dni", () => {
    expect(calculateShippingDate(at(8, 10)).getDate()).toBe(9);
  });

  it("komunikaty dla 1, 2 i 3+ dni", () => {
    expect(getShippingInfo(at(8, 10))).toBe("Kup do 13:00 - dostawa jutro");
    expect(getShippingInfo(at(8, 10), true)).toBe("U Ciebie jutro");
    expect(getShippingInfo(at(8, 14))).toBe("U Ciebie pojutrze");
    // piątek 11 + 3 dni = poniedziałek
    expect(getShippingInfo(at(11, 10))).toBe("U Ciebie w poniedziałek");
  });
});
