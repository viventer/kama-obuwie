import { HIGHLIGHT_COST_GROSZE } from "@/modules/promotions/schemas";

/** The Polish form of a noun for a count: 1 oferta, 2 oferty, 5 ofert, 22 oferty, 12 ofert. */
export function plural(
  count: number,
  one: string,
  few: string,
  many: string,
): string {
  if (count === 1) return one;
  const last = count % 10;
  const lastTwo = count % 100;
  return last >= 2 && last <= 4 && !(lastTwo >= 12 && lastTwo <= 14)
    ? few
    : many;
}

/** "1 oferta", "2 oferty", "5 ofert". */
export const offersLabel = (count: number): string =>
  `${count} ${plural(count, "oferta", "oferty", "ofert")}`;

/** "1 dzień", "5 dni". */
export const daysLabel = (count: number): string =>
  count === 1 ? "1 dzień" : `${count} dni`;

/** "5,90 zł". */
export const groszeLabel = (grosze: number): string =>
  `${(grosze / 100).toFixed(2).replace(".", ",")} zł`;

export const costLabel = (offers: number): string =>
  groszeLabel(offers * HIGHLIGHT_COST_GROSZE);

/** "2026-12-11" → "11.12.2026". */
export const dayLabel = (day: string): string =>
  day.split("-").reverse().join(".");

const momentParts = new Intl.DateTimeFormat("en-GB", {
  timeZone: "Europe/Warsaw",
  day: "2-digit",
  month: "2-digit",
  year: "numeric",
  hour: "2-digit",
  minute: "2-digit",
  hourCycle: "h23",
});

/** "11.12.2026, 09:42" in Warsaw time, whatever the time zone of the machine. */
export function momentLabel(moment: string): string {
  const parts = Object.fromEntries(
    momentParts
      .formatToParts(new Date(moment))
      .map(({ type, value }) => [type, value]),
  );
  return `${parts.day}.${parts.month}.${parts.year}, ${parts.hour}:${parts.minute}`;
}

/** A decimal with a comma and at most one digit: "18,8", "12". */
export const pointsLabel = (value: number): string =>
  String(Math.round(value * 10) / 10).replace(".", ",");

/** Orders per visit of the colour in percent, "1,3%". */
export function conversionLabel(orders: number, visits: number): string {
  if (visits === 0) return "0%";
  return `${pointsLabel((orders / visits) * 100)}%`;
}
