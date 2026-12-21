import "server-only";

import { addCalendarDays, getPolandDateString } from "@/lib/datetime";
import { isPolishHoliday } from "@/lib/shipping-date";

// Days are `YYYY-MM-DD` and hours are those of Polish clocks, whatever the clock of the server says.

/** The first and the last hour of the sync (spec §3.1). */
const OPENS = "07:00";
const CLOSES = "21:00";
const STALE_AFTER_MS = 45 * 60_000;

/** The moment when Polish clocks show `time` ("07:00") on this day. They change at 2 or 3 a.m., never at `time`. */
export function polishTime(day: string, time: string): string {
  const summer = new Date(`${day}T${time}:00+02:00`);
  return (
    clockOf(summer) === time ? summer : new Date(`${day}T${time}:00+01:00`)
  ).toISOString();
}

/** "HH:MM" on Polish clocks. */
const clockOf = (date: Date): string =>
  new Intl.DateTimeFormat("en-GB", {
    timeZone: "Europe/Warsaw",
    hour: "2-digit",
    minute: "2-digit",
  }).format(date);

export const reminderTime = (day: string): string => polishTime(day, OPENS);

/** Whole calendar days from one day to another, negative when `to` is earlier. */
export const daysBetween = (from: string, to: string): number =>
  Math.round((Date.parse(to) - Date.parse(from)) / 86_400_000);

/** The first run is at 7:00 and the last one at 21:00. */
export function isSyncTime(now: Date): boolean {
  const clock = clockOf(now);
  return clock >= OPENS && clock <= CLOSES;
}

/** More than 45 minutes of the working hours passed since the last success. The night does not count. */
export function isStale(lastSuccessAt: string | null, now: Date): boolean {
  if (!lastSuccessAt) return true;
  const today = getPolandDateString(now);
  const missed = [addCalendarDays(today, -1), today].reduce((sum, day) => {
    const from = Math.max(
      Date.parse(lastSuccessAt),
      Date.parse(polishTime(day, OPENS)),
    );
    const to = Math.min(now.getTime(), Date.parse(polishTime(day, CLOSES)));
    return sum + Math.max(0, to - from);
  }, 0);
  return missed > STALE_AFTER_MS;
}

/** Not a weekend and not a public holiday. 24 December is one since 2025, and the shop's calendar does not have it. */
function isWorkingDay(day: string): boolean {
  const [year, month, date] = day.split("-").map(Number);
  const local = new Date(year, month - 1, date);
  return (
    local.getDay() !== 6 && !day.endsWith("-12-24") && !isPolishHoliday(local)
  );
}

/** The day that is `count` working days later, or earlier when `count` is negative. */
export function addWorkingDays(day: string, count: number): string {
  let result = day;
  for (let left = Math.abs(count); left > 0; ) {
    result = addCalendarDays(result, Math.sign(count));
    if (isWorkingDay(result)) left -= 1;
  }
  return result;
}

/** 24 hours of working days after `from`: the time to answer a discussion for the first time. */
export function firstReplyDue(from: string): string {
  const day = getPolandDateString(new Date(from));
  if (isWorkingDay(day))
    return polishTime(addWorkingDays(day, 1), clockOf(new Date(from)));
  // On a day off the hours start to count at the midnight of the next working day.
  return polishTime(addCalendarDays(addWorkingDays(day, 1), 1), "00:00");
}
