import { getPolandDateString } from "@/lib/datetime";
import { formatZloty } from "@/lib/money";

/**
 * Dates and amounts as the panel writes them (mockup D). Pure and with the Polish time zone spelled out, so the server
 * and the browser print the same. Every function that says "today" takes `now`.
 */

const WEEKDAYS = ["nd", "pn", "wt", "śr", "cz", "pt", "sb"] as const;
const MONTHS_OF_DAY = [
  "stycznia",
  "lutego",
  "marca",
  "kwietnia",
  "maja",
  "czerwca",
  "lipca",
  "sierpnia",
  "września",
  "października",
  "listopada",
  "grudnia",
] as const;

const clockFormat = new Intl.DateTimeFormat("pl-PL", {
  timeZone: "Europe/Warsaw",
  hour: "numeric",
  minute: "2-digit",
  hourCycle: "h23",
});

/** The Polish day of an instant, or the day itself. */
export const dayOf = (value: string): string =>
  value.length === 10 ? value : getPolandDateString(new Date(value));

/** Whole days from one day to another, negative when it is earlier. */
export function daysBetween(from: string, to: string): number {
  const [fromYear, fromMonth, fromDay] = from.split("-").map(Number);
  const [toYear, toMonth, toDay] = to.split("-").map(Number);
  return Math.round(
    (Date.UTC(toYear, toMonth - 1, toDay) -
      Date.UTC(fromYear, fromMonth - 1, fromDay)) /
      86_400_000,
  );
}

/** "10:15". */
export const clock = (iso: string): string =>
  clockFormat.format(new Date(iso)).replace(/^(\d):/, "$1:");

/** "14.12". */
export function shortDate(value: string): string {
  const [, month, day] = dayOf(value).split("-");
  return `${Number(day)}.${month}`;
}

/** "pn 14.12". */
export function weekdayDate(value: string): string {
  const [year, month, day] = dayOf(value).split("-").map(Number);
  const weekday = new Date(Date.UTC(year, month - 1, day)).getUTCDay();
  return `${WEEKDAYS[weekday]} ${shortDate(value)}`;
}

/** "14 grudnia 2026", for the label of a day in the calendar. */
export function longDate(day: string): string {
  const [year, month, date] = day.split("-").map(Number);
  return `${date} ${MONTHS_OF_DAY[month - 1]} ${year}`;
}

/** "dziś 10:15", "wczoraj 10:15", "12.12 10:15". */
export function when(iso: string, now: string): string {
  const ago = daysBetween(dayOf(iso), dayOf(now));
  const time = clock(iso);
  if (ago === 0) return `dziś ${time}`;
  if (ago === 1) return `wczoraj ${time}`;
  return `${shortDate(iso)} ${time}`;
}

/** "po terminie", "dziś", "jutro", "za 3 dni". */
export function untilDay(day: string, now: string): string {
  const left = daysBetween(dayOf(now), day);
  if (left < 0) return "po terminie";
  if (left === 0) return "dziś";
  if (left === 1) return "jutro";
  return `za ${left} dni`;
}

/** "249,99 zł" from grosze. */
export const money = (grosze: number): string => formatZloty(grosze / 100);

/** What a person types for an amount ("50", "50,5", "50.00 zł") in grosze, or null when it is not an amount. */
export function groszeFromInput(text: string): number | null {
  const cleaned = text.replace(/\s|zł/gi, "").replace(",", ".");
  if (!/^\d+(\.\d{1,2})?$/.test(cleaned)) return null;
  return Math.round(Number(cleaned) * 100);
}

/** The first words of an offer's name, as the list and the order show it. */
export const shortName = (name: string): string =>
  name.split(" ").slice(0, 3).join(" ");

/** "1 szt." for the stock of a size. */
export const pieces = (count: number): string => `${count} szt.`;

/** A size of a file for the list of attachments: "0,4 MB" or "48 kB". */
export function fileSize(bytes: number): string {
  if (bytes >= 1_000_000)
    return `${(bytes / 1_000_000).toFixed(1).replace(".", ",")} MB`;
  return `${Math.max(1, Math.round(bytes / 1000))} kB`;
}
