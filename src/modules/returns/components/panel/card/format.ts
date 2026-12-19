/** "1 para", "2 pary", "5 par", "22 pary", "12 par". */
export function pairsLabel(count: number): string {
  if (count === 1) return "1 para";
  const last = count % 10;
  const lastTwo = count % 100;
  const few = last >= 2 && last <= 4 && !(lastTwo >= 12 && lastTwo <= 14);
  return `${count} ${few ? "pary" : "par"}`;
}

/** "1 dzień", "5 dni". */
export const daysLabel = (count: number): string =>
  count === 1 ? "1 dzień" : `${count} dni`;

/** "129,99 zł" from grosze. */
export const moneyLabel = (grosze: number): string =>
  `${(grosze / 100).toFixed(2).replace(".", ",")} zł`;

/** "129,99", for the field of the amount. */
export const amountInput = (grosze: number): string =>
  (grosze / 100).toFixed(2).replace(".", ",");

/**
 * What an employee typed in the field of the amount, in grosze. Null when it is not an amount of at most two decimals.
 * "1 299,50", "129.9" and "130" are fine; the server checks the rest.
 */
export function parseAmount(text: string): number | null {
  const normalized = text.replace(/\s/g, "").replace(",", ".");
  if (!/^\d+(\.\d{1,2})?$/.test(normalized)) return null;
  return Math.round(Number(normalized) * 100);
}

const dayParts = new Intl.DateTimeFormat("en-GB", {
  timeZone: "Europe/Warsaw",
  day: "2-digit",
  month: "2-digit",
  year: "numeric",
});

const momentParts = new Intl.DateTimeFormat("en-GB", {
  timeZone: "Europe/Warsaw",
  day: "2-digit",
  month: "2-digit",
  year: "numeric",
  hour: "2-digit",
  minute: "2-digit",
  hourCycle: "h23",
});

function parts(format: Intl.DateTimeFormat, iso: string) {
  return Object.fromEntries(
    format.formatToParts(new Date(iso)).map(({ type, value }) => [type, value]),
  );
}

/** "11.12.2026" in Warsaw time. */
export function dayLabel(iso: string): string {
  const { day, month, year } = parts(dayParts, iso);
  return `${day}.${month}.${year}`;
}

/** "11.12.2026, 14:12" in Warsaw time. */
export function momentLabel(iso: string): string {
  const { day, month, year, hour, minute } = parts(momentParts, iso);
  return `${day}.${month}.${year}, ${hour}:${minute}`;
}

/** The 10-digit code as it is read out: "4821 903 476". */
export const codeLabel = (code: string): string =>
  code.length === 10
    ? `${code.slice(0, 4)} ${code.slice(4, 7)} ${code.slice(7)}`
    : code;

/** The 26 digits in groups: "46 9999 0000 0000 1234 5678 9012". */
export const accountLabel = (digits: string): string =>
  `${digits.slice(0, 2)} ${digits.slice(2).replace(/(.{4})(?=.)/g, "$1 ")}`;
