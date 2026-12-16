/**
 * The texts of the bundle pages. The server and the browser must write the same ones (hydration), so days and hours are
 * read in Warsaw and month names are our own, not those of the machine's ICU data.
 */
import { getCategoryDisplayName } from "@/modules/catalog/categories";
import type { Season } from "@/modules/catalog/schemas";
import type { BundleCategory } from "../schemas";

/** The Polish form of a noun for a count: 1 zestaw, 2–4 zestawy (but 12–14 zestawów), 5 zestawów. */
export function pluralForm(
  count: number,
  [one, few, many]: readonly [one: string, few: string, many: string],
): string {
  if (count === 1) return one;
  const last = count % 10;
  const lastTwo = count % 100;
  return last >= 2 && last <= 4 && !(lastTwo >= 12 && lastTwo <= 14)
    ? few
    : many;
}

export const capitalize = (text: string): string =>
  text.charAt(0).toLocaleUpperCase("pl") + text.slice(1);

/** "Botki damskie". */
export const categoryLabel = (
  category: Pick<BundleCategory, "name" | "rootCategory">,
): string => capitalize(getCategoryDisplayName(category));

export const seasonLabel = (season: Season): string => capitalize(season);

export const SET_FORMS = ["zestaw", "zestawy", "zestawów"] as const;

/** "1 para", "3 pary", "5 par". */
export const pairsLabel = (count: number): string =>
  `${count} ${pluralForm(count, ["para", "pary", "par"])}`;

export const coloursLabel = (count: number): string =>
  `${count} ${pluralForm(count, ["kolor", "kolory", "kolorów"])}`;

export const offersLabel = (count: number): string =>
  `${count} ${pluralForm(count, ["oferta", "oferty", "ofert"])}`;

/** "w 2 zestawach", "w żadnym zestawie". */
export const inBundlesLabel = (count: number): string =>
  count === 0
    ? "w żadnym zestawie"
    : `w ${count} ${pluralForm(count, ["zestawie", "zestawach", "zestawach"])}`;

const MONTHS = [
  "sty",
  "lut",
  "mar",
  "kwi",
  "maj",
  "cze",
  "lip",
  "sie",
  "wrz",
  "paź",
  "lis",
  "gru",
];

/** "2026-12-08" → "8 gru". */
export function shortDay(day: string): string {
  const [, month, date] = day.split("-").map(Number);
  return `${date} ${MONTHS[month - 1]}`;
}

const warsawDay = new Intl.DateTimeFormat("en-CA", {
  timeZone: "Europe/Warsaw",
});
const warsawTime = new Intl.DateTimeFormat("en-GB", {
  timeZone: "Europe/Warsaw",
  hour: "2-digit",
  minute: "2-digit",
  hourCycle: "h23",
});

/** "dziś o 9:14", "wczoraj o 17:03", "8 gru o 9:14". `now` comes from the server, the same for both renders. */
export function momentLabel(moment: string, now: number): string {
  const at = new Date(moment).getTime();
  const [hour, minute] = warsawTime.format(at).split(":");
  const day = warsawDay.format(at);
  const prefix =
    day === warsawDay.format(now)
      ? "dziś"
      : day === warsawDay.format(now - 24 * 60 * 60_000)
        ? "wczoraj"
        : shortDay(day);
  return `${prefix} o ${Number(hour)}:${minute}`;
}
