import { addCalendarDays } from "@/lib/datetime";

/** Easter Sunday of a year (Meeus, Jones and Butcher), as `YYYY-MM-DD`. */
function easter(year: number): string {
  const a = year % 19;
  const b = Math.floor(year / 100);
  const c = year % 100;
  const d = Math.floor(b / 4);
  const e = b % 4;
  const f = Math.floor((b + 8) / 25);
  const g = Math.floor((b - f + 1) / 3);
  const h = (19 * a + b - d - g + 15) % 30;
  const i = Math.floor(c / 4);
  const k = c % 4;
  const l = (32 + 2 * e + 2 * i - h - k) % 7;
  const m = Math.floor((a + 11 * h + 22 * l) / 451);
  const month = Math.floor((h + l - 7 * m + 114) / 31);
  const day = ((h + l - 7 * m + 114) % 31) + 1;
  return `${year}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
}

const FIXED_HOLIDAYS = [
  "01-01",
  "01-06",
  "05-01",
  "05-03",
  "08-15",
  "11-01",
  "11-11",
  "12-24",
  "12-25",
  "12-26",
];

const isHoliday = (day: string): boolean => {
  const year = Number(day.slice(0, 4));
  const base = easter(year);
  return (
    FIXED_HOLIDAYS.includes(day.slice(5)) ||
    [0, 1, 49, 60].some((offset) => addCalendarDays(base, offset) === day)
  );
};

const isWeekend = (day: string): boolean => {
  const [year, month, date] = day.split("-").map(Number);
  const weekday = new Date(Date.UTC(year, month - 1, date)).getUTCDay();
  return weekday === 0 || weekday === 6;
};

/** The day that is `count` working days after `day`: no weekends and no Polish public holidays. Only for the buttons. */
export function addWorkingDays(day: string, count: number): string {
  let current = day;
  let left = count;
  while (left > 0) {
    current = addCalendarDays(current, 1);
    if (!isWeekend(current) && !isHoliday(current)) left--;
  }
  return current;
}
