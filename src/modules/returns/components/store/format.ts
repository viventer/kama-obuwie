import { getPolandDateString } from "@/lib/datetime";
import { formatZloty } from "@/lib/money";

/** "04.12.2026" from an ISO instant or from a Polish calendar day (YYYY-MM-DD). The server and the browser agree on it. */
export function formatDay(value: string): string {
  const day = /^\d{4}-\d{2}-\d{2}$/.test(value)
    ? value
    : getPolandDateString(new Date(value));
  const [year, month, date] = day.split("-");
  return `${date}.${month}.${year}`;
}

/** "129,99 zł" from grosze. */
export const zloty = (grosze: number): string => formatZloty(grosze / 100);

/** "1 para", "2 pary", "5 par", with a hard space so the number stays with the word. */
export function pairs(count: number): string {
  const few =
    count % 10 >= 2 &&
    count % 10 <= 4 &&
    (count % 100 < 10 || count % 100 > 20);
  return `${count}\u00a0${count === 1 ? "para" : few ? "pary" : "par"}`;
}

/** "6482193507" as "6482 1935 07", with hard spaces so the code never breaks into two lines. */
export const groupCode = (code: string): string =>
  code.replace(/\s/g, "").replace(/(\d{4})(?=\d)/g, "$1\u00a0");
