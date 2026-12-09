import { describe, expect, it } from "vitest";
import { addCalendarDays, getPolandDateString } from "@/helpers/datetime";

describe("getPolandDateString", () => {
  it("używa kalendarza Europe/Warsaw, nie UTC", () => {
    // 23:30 UTC 31 grudnia to już 1 stycznia w Warszawie (UTC+1)
    expect(getPolandDateString(new Date("2026-12-31T23:30:00Z"))).toBe("2027-01-01");
    expect(getPolandDateString(new Date("2026-07-01T21:59:00Z"))).toBe("2026-07-01");
    expect(getPolandDateString(new Date("2026-07-01T22:00:00Z"))).toBe("2026-07-02");
  });
});

describe("addCalendarDays", () => {
  it("przesuwa o dni kalendarzowe przez granice miesięcy, lat i lat przestępnych", () => {
    expect(addCalendarDays("2026-12-31", 1)).toBe("2027-01-01");
    expect(addCalendarDays("2028-02-28", 1)).toBe("2028-02-29");
    expect(addCalendarDays("2026-03-01", -1)).toBe("2026-02-28");
  });

  it("nie dryfuje na zmianie czasu (DST)", () => {
    expect(addCalendarDays("2026-03-28", 2)).toBe("2026-03-30");
    expect(addCalendarDays("2026-10-24", 2)).toBe("2026-10-26");
  });
});
