import { describe, expect, it } from "vitest";
import { calculateShippingDays } from "@/modules/storefront/store";

// Local dates, so the tests do not depend on the machine time zone.
// December 2026: 7 Mon, 8 Tue, 9 Wed, 10 Thu, 11 Fri, 12 Sat, 13 Sun.
const at = (day: number, hour: number, minute = 0) =>
  new Date(2026, 11, day, hour, minute);

describe("calculateShippingDays", () => {
  it("applies the hourly cut-offs per weekday", () => {
    expect({
      tue1000: calculateShippingDays(at(8, 10)),
      tue1300: calculateShippingDays(at(8, 13, 0)),
      tue1301: calculateShippingDays(at(8, 13, 1)),
      thu1200: calculateShippingDays(at(10, 12)),
      thu1400: calculateShippingDays(at(10, 14)),
      fri: calculateShippingDays(at(11, 9)),
      sat0800: calculateShippingDays(at(12, 8, 0)),
      sat0801: calculateShippingDays(at(12, 8, 1)),
      sun: calculateShippingDays(at(13, 12)),
    }).toEqual({
      tue1000: 1,
      tue1300: 1,
      tue1301: 2,
      thu1200: 1,
      thu1400: 4,
      fri: 3,
      sat0800: 2,
      sat0801: 3,
      sun: 2,
    });
  });

  it("adds days for a holiday on the order day and in the delivery period", () => {
    expect({
      orderOnHoliday: calculateShippingDays(new Date(2026, 11, 25, 9)),
      holidayNextDay: calculateShippingDays(new Date(2026, 3, 30, 9)),
      noHoliday: calculateShippingDays(new Date(2026, 11, 23, 9)),
    }).toEqual({ orderOnHoliday: 3, holidayNextDay: 2, noHoliday: 1 });
  });

  it("knows movable holidays (Easter Monday 2026-04-06)", () => {
    expect(calculateShippingDays(new Date(2026, 3, 4, 10))).toBe(4);
  });
});
