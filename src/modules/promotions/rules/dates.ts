// Calendar dates as "YYYY-MM-DD" in Europe/Warsaw. Days are counted between whole dates, so the time of day
// and the time zone of the machine never change a result.

const DAY_MS = 86_400_000;

const toMs = (date: string): number => {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date))
    throw new Error(`Invalid date: ${date}`);
  const ms = Date.parse(`${date}T00:00:00Z`);
  if (Number.isNaN(ms)) throw new Error(`Invalid date: ${date}`);
  return ms;
};

/** Whole days from `from` to `to`, negative when `to` is earlier. */
export const daysBetween = (from: string, to: string): number =>
  Math.round((toMs(to) - toMs(from)) / DAY_MS);

export const addDays = (date: string, days: number): string =>
  new Date(toMs(date) + days * DAY_MS).toISOString().slice(0, 10);

/** Month (0-11) of the date. */
export const monthOf = (date: string): number =>
  new Date(toMs(date)).getUTCMonth();

/** The calendar date in Warsaw at the given moment. The caller passes the moment, the rules never read the clock. */
export const warsawDate = (moment: Date): string =>
  new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Warsaw" }).format(
    moment,
  );
