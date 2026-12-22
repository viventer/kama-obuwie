import type { SalutationForm } from "../types";
import { formatAmount } from "./reply-fields";

/**
 * Reading a text that the model wrote, for `check` (K5, K7): the amounts and dates in it, the form of address, the fields
 * that were left, the size. Pure.
 */

const MONTHS = [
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
];

/** `189,99 zł`, `1 189,99 zł`, `20 zł`, `20 złotych`, `20 PLN`: in grosze. */
const AMOUNT =
  /(?<![\d.,])(\d{1,3}(?:[ \u00a0]\d{3})+|\d+)(?:[.,](\d{1,2}))?(?!\d)\s*(?:zł|zl|pln|złotych|złote|złoty|zloty)(?![\p{L}])/giu;

export function amountsIn(text: string): number[] {
  return [...text.matchAll(AMOUNT)].map(([, whole, fraction]) => {
    const zloty = Number(whole.replace(/[ \u00a0]/g, ""));
    return zloty * 100 + Number((fraction ?? "").padEnd(2, "0"));
  });
}

export type DateMention = { day: number; month: number; year: number | null };

const TEXT_DATE = new RegExp(
  String.raw`(?<!\d)(\d{1,2})\s+(${MONTHS.join("|")})(?:\s+(\d{4}))?(?![\p{L}])`,
  "giu",
);
const NUMERIC_DATE = /(?<![\d.,/-])(\d{1,2})\.(\d{1,2})(?:\.(\d{2,4}))?(?!\d)/g;

const yearOf = (year: string | undefined): number | null =>
  year === undefined ? null : Number(year) + (year.length === 2 ? 2000 : 0);

/** `3 grudnia 2026`, `3 grudnia`, `3.12.2026`, `03.12`. A numeric group that is no day and month is not a date. */
export function datesIn(text: string): DateMention[] {
  const mentions: DateMention[] = [];
  for (const [, day, month, year] of text.matchAll(TEXT_DATE))
    mentions.push({
      day: Number(day),
      month: MONTHS.indexOf(month.toLowerCase()) + 1,
      year: yearOf(year),
    });
  for (const [, day, month, year] of text.matchAll(NUMERIC_DATE))
    if (
      Number(day) >= 1 &&
      Number(day) <= 31 &&
      Number(month) >= 1 &&
      Number(month) <= 12
    )
      mentions.push({
        day: Number(day),
        month: Number(month),
        year: yearOf(year),
      });
  return mentions.filter(({ day }) => day >= 1 && day <= 31);
}

const sameDate = (a: DateMention, b: DateMention): boolean =>
  a.day === b.day &&
  a.month === b.month &&
  (a.year === null || b.year === null || a.year === b.year);

/**
 * The first amount or date of `text` that is none of those in `allowed` (texts that code or the administrator gave), as a
 * reason for `check`. Null when there is no such value (K5).
 */
export function foreignValue(text: string, allowed: string[]): string | null {
  const amounts = new Set(allowed.flatMap(amountsIn));
  for (const amount of amountsIn(text))
    if (!amounts.has(amount)) return `kwota ${formatAmount(amount)}`;
  const dates = allowed.flatMap(datesIn);
  for (const mention of datesIn(text))
    if (!dates.some((date) => sameDate(date, mention)))
      return `data ${mention.day}.${mention.month}`;
  return null;
}

const FORMS = {
  PANI: /(?<![\p{L}])pani(?:ą|ej|om|ach)?(?![\p{L}])/iu,
  PAN: /(?<![\p{L}])pan(?:a|u|em|ie)?(?![\p{L}])/iu,
  PANSTWO: /(?<![\p{L}])państw(?:o|a|u|em)(?![\p{L}])/iu,
} satisfies Record<SalutationForm, RegExp>;

/** A form of address other than the one that code fixed (K7). A word of the right one is fine. */
export function foreignAddress(
  text: string,
  form: SalutationForm,
): string | null {
  for (const [other, pattern] of Object.entries(FORMS))
    if (other !== form) {
      const found = pattern.exec(text);
      if (found) return found[0];
    }
  return null;
}

/** What is left of a template: `{rozmiar}`. */
export const leftoverFields = (text: string): string[] => [
  ...new Set(text.match(/\{[^{}\n]{1,40}\}/g) ?? []),
];

const escapeRegExp = (text: string) =>
  text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

/** The size as a separate number in one of the messages: 38 is not in „138”, „38,5” or „38cm”. */
export function isSizeIn(size: string, messages: string[]): boolean {
  const pattern = new RegExp(
    String.raw`(?<![\p{L}\p{N}])${escapeRegExp(size.trim())}(?![\p{L}\p{N}])(?![.,]\d)`,
    "iu",
  );
  return size.trim() !== "" && messages.some((text) => pattern.test(text));
}
