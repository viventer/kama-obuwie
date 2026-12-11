import { describe, expect, it } from "vitest";
import { addCalendarDays, getPolandDateString } from "@/helpers/datetime";

describe("getPolandDateString", () => {
  it("uses the Europe/Warsaw calendar, not UTC", () => {
    expect({
      winterMidnight: getPolandDateString(new Date("2026-12-31T23:30:00Z")),
      summerBefore: getPolandDateString(new Date("2026-07-01T21:59:00Z")),
      summerAfter: getPolandDateString(new Date("2026-07-01T22:00:00Z")),
    }).toEqual({
      winterMidnight: "2027-01-01",
      summerBefore: "2026-07-01",
      summerAfter: "2026-07-02",
    });
  });
});

describe("addCalendarDays", () => {
  it("crosses month, year, leap-year and DST boundaries without drift", () => {
    expect({
      year: addCalendarDays("2026-12-31", 1),
      leap: addCalendarDays("2028-02-28", 1),
      back: addCalendarDays("2026-03-01", -1),
      springDst: addCalendarDays("2026-03-28", 2),
      autumnDst: addCalendarDays("2026-10-24", 2),
    }).toEqual({
      year: "2027-01-01",
      leap: "2028-02-29",
      back: "2026-02-28",
      springDst: "2026-03-30",
      autumnDst: "2026-10-26",
    });
  });
});
