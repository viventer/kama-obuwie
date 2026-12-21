/**
 * Dates as the indicator and the settings write them (mockup D): Polish time, "dziś 9:15", "13.12 9:15", "wt 16.12". Pure,
 * `now` is always passed in so the same text can be drawn from fixtures.
 */
const WARSAW = "Europe/Warsaw";
const DAY_NAMES = ["nd", "pn", "wt", "śr", "cz", "pt", "sb"] as const;
const DAY_MS = 24 * 60 * 60 * 1000;

const partsOf = new Intl.DateTimeFormat("en-GB", {
  timeZone: WARSAW,
  year: "numeric",
  month: "numeric",
  day: "numeric",
  hour: "numeric",
  minute: "numeric",
  hourCycle: "h23",
});

function warsaw(at: number | string | Date) {
  const parts = Object.fromEntries(
    partsOf.formatToParts(new Date(at)).map(({ type, value }) => [type, value]),
  );
  const year = Number(parts.year);
  const month = Number(parts.month);
  const day = Number(parts.day);
  return {
    month,
    day,
    hour: Number(parts.hour),
    minute: Number(parts.minute),
    /** A day number that grows by 1 a day, so a difference of two is the number of calendar days. */
    dayNumber: Date.UTC(year, month - 1, day) / DAY_MS,
    weekday: new Date(Date.UTC(year, month - 1, day)).getUTCDay(),
  };
}

/** "9:15" */
export function clockOf(at: number | string | Date): string {
  const { hour, minute } = warsaw(at);
  return `${hour}:${String(minute).padStart(2, "0")}`;
}

/** "16.12" */
export function dayMonthOf(at: number | string | Date): string {
  const { day, month } = warsaw(at);
  return `${day}.${String(month).padStart(2, "0")}`;
}

/** "wt 16.12" */
export function weekdayOf(at: number | string | Date): string {
  return `${DAY_NAMES[warsaw(at).weekday]} ${dayMonthOf(at)}`;
}

/** Calendar days from `now` to `at` in Polish time: 0 today, 1 tomorrow, -1 yesterday. */
export function daysFrom(now: number, at: number | string | Date): number {
  return warsaw(at).dayNumber - warsaw(now).dayNumber;
}

/** "dziś 9:15", "wczoraj 9:15", "13.12 9:15" */
export function whenOf(at: number | string | Date, now: number): string {
  const ago = -daysFrom(now, at);
  const clock = clockOf(at);
  return ago === 0
    ? `dziś ${clock}`
    : ago === 1
      ? `wczoraj ${clock}`
      : `${dayMonthOf(at)} ${clock}`;
}

/** "po terminie", "dziś", "jutro", "za 3 dni" */
export function inDays(days: number): string {
  return days < 0
    ? "po terminie"
    : days === 0
      ? "dziś"
      : days === 1
        ? "jutro"
        : `za ${days} dni`;
}
