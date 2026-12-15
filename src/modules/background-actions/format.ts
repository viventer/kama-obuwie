import type { ResultButton } from "@/server/background-actions/types";

type Forms = readonly [one: string, few: string, many: string];

/** The Polish form of a noun for a count: 1 etykieta, 2–4 etykiety (but 12–14 etykiet), 5 etykiet. */
export function pluralForm(count: number, [one, few, many]: Forms): string {
  if (count === 1) return one;
  const lastDigit = count % 10;
  const lastTwo = count % 100;
  return lastDigit >= 2 && lastDigit <= 4 && !(lastTwo >= 12 && lastTwo <= 14)
    ? few
    : many;
}

/** "3 elementy". */
export const countLabel = (count: number, forms: Forms): string =>
  `${count} ${pluralForm(count, forms)}`;

export const ITEM_FORMS: Forms = ["element", "elementy", "elementów"];

/** The noun of one item of an action type (`BackgroundActionsResponse.nouns`); "element" when the type has none. */
export const itemNounOf = (
  nouns: Record<string, Forms> | undefined,
  type: string,
): Forms => nouns?.[type] ?? ITEM_FORMS;

/** The text of the result button: "Pobierz 1 etykietę", "Pobierz 3 etykiety", "Pobierz 10 etykiet". */
export const resultButtonLabel = (
  { verb, noun }: ResultButton,
  count: number,
): string => `${verb} ${countLabel(count, noun)}`;

const WARSAW = "Europe/Warsaw";
const dayOf = new Intl.DateTimeFormat("sv-SE", { timeZone: WARSAW });
const clockOf = new Intl.DateTimeFormat("pl-PL", {
  timeZone: WARSAW,
  hour: "2-digit",
  minute: "2-digit",
  hourCycle: "h23",
});
const shortDayOf = new Intl.DateTimeFormat("pl-PL", {
  timeZone: WARSAW,
  day: "numeric",
  month: "numeric",
});

/** "10:12" in Warsaw time. */
export const clock = (at: number): string => clockOf.format(at);

/** "dziś, 10:12", "wczoraj, 17:03", "9.12, 03:00". */
export function dayAndClock(at: number, now: number): string {
  const day = dayOf.format(at);
  const prefix =
    day === dayOf.format(now)
      ? "dziś"
      : day === dayOf.format(now - 24 * 60 * 60 * 1000)
        ? "wczoraj"
        : shortDayOf.format(at);
  return `${prefix}, ${clock(at)}`;
}

/** "za chwilę", "za 5 min" for the next automatic attempt. */
export function inMinutes(at: number, now: number): string {
  const seconds = Math.max(0, Math.round((at - now) / 1000));
  return seconds < 45 ? "za chwilę" : `za ${Math.round(seconds / 60)} min`;
}
