const WARSAW = "Europe/Warsaw";

const parts = (iso: string, options: Intl.DateTimeFormatOptions) =>
  Object.fromEntries(
    new Intl.DateTimeFormat("pl-PL", { timeZone: WARSAW, ...options })
      .formatToParts(new Date(iso))
      .map(({ type, value }) => [type, value]),
  );

/** "19.12.2026" in Polish time. */
export function formatDate(iso: string): string {
  const { day, month, year } = parts(iso, {
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
  });
  return `${day}.${month}.${year}`;
}

/** "13:05" in Polish time. */
export function formatTime(iso: string): string {
  const { hour, minute } = parts(iso, {
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  });
  return `${hour}:${minute}`;
}

/** "9,99 zł", from grosze. A no-break space keeps the amount in one line. */
export const zl = (grosze: number): string =>
  `${(grosze / 100).toFixed(2).replace(".", ",")}\u00a0zł`;

/** "1 para", "2 pary", "5 par". */
export function pairs(count: number): string {
  const last = count % 10;
  const teen = count % 100 >= 12 && count % 100 <= 14;
  if (count === 1) return "1 para";
  return last >= 2 && last <= 4 && !teen ? `${count} pary` : `${count} par`;
}
