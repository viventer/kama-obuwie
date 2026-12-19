import type { ReturnRow } from "@/modules/returns/schemas";
import type { StoreReturnStatus } from "@/modules/returns/status";

const WARSAW = "Europe/Warsaw";
const dayOf = new Intl.DateTimeFormat("sv-SE", { timeZone: WARSAW });
const dateOf = new Intl.DateTimeFormat("pl-PL", {
  timeZone: WARSAW,
  day: "2-digit",
  month: "2-digit",
  year: "numeric",
});
const clockOf = new Intl.DateTimeFormat("pl-PL", {
  timeZone: WARSAW,
  hour: "2-digit",
  minute: "2-digit",
  hourCycle: "h23",
});
const DAY_MS = 24 * 60 * 60 * 1000;

/** "dziś", "wczoraj" or "08.12.2026" in Warsaw time. `now` comes from the server, so both renders agree. */
export function dayLabel(moment: string, now: number): string {
  const at = Date.parse(moment);
  const day = dayOf.format(at);
  if (day === dayOf.format(now)) return "dziś";
  if (day === dayOf.format(now - DAY_MS)) return "wczoraj";
  return dateOf.format(at);
}

/** "dziś 14:00", "wczoraj 14:00", "08.12.2026 14:00". */
export const dayAndClockLabel = (moment: string, now: number): string =>
  `${dayLabel(moment, now)} ${clockOf.format(Date.parse(moment))}`;

export const SOURCE_LABELS: Record<ReturnRow["source"], string> = {
  SHOP: "Sklep",
  ALLEGRO: "Allegro",
};

export const PAYMENT_LABELS: Record<ReturnRow["payment"], string> = {
  P24: "Przelewy24",
  COD: "pobranie, przelew",
  ALLEGRO: "Allegro Finanse",
};

/** The colour of the status: red for what is wrong, the accent for what waits for us, green for done. */
export const STATUS_TONES: Partial<Record<StoreReturnStatus, string>> = {
  DELIVERED: "bg-accent/50",
  HELD: "bg-accent/50",
  NEEDS_CHECK: "bg-destructive/50",
  REJECTED: "bg-destructive/50",
  DONE: "bg-success/50",
};

/** The button of a store row, null for a row that only opens: an arrow then. */
export function getActionLabel({
  status,
  problem,
}: Pick<ReturnRow, "status" | "problem">): string | null {
  if (status === "DELIVERED") return "Zwróć wpłatę";
  if (status === "HELD") return "Dokończ";
  if (status === "NEEDS_CHECK") {
    return problem === "NO_CODE" ? "Utwórz kod" : "Sprawdź";
  }
  // A finished return with a missing step: stock to compare by hand, or a step to repeat.
  if (problem === "STOCK_CHECK") return "Sprawdź";
  if (problem) return "Ponów";
  return null;
}

const PARCELS: readonly [string, string, string] = [
  "paczkę",
  "paczki",
  "paczek",
];

function formOf(
  count: number,
  [one, few, many]: readonly [string, string, string],
) {
  if (count === 1) return one;
  const last = count % 10;
  const lastTwo = count % 100;
  return last >= 2 && last <= 4 && !(lastTwo >= 12 && lastTwo <= 14)
    ? few
    : many;
}

/**
 * The message after "Odśwież statusy": how many parcels were asked about and what moved.
 * "Sprawdziliśmy 2 paczki. Dotarła 1: zamówienie M2KHT53."
 */
export function getRefreshMessage({
  checked,
  changed,
  delivered,
}: {
  checked: number;
  changed: number;
  delivered: string[];
}): string {
  if (checked === 0) return "Nie ma paczek do sprawdzenia.";
  const parts = [`Sprawdziliśmy ${checked} ${formOf(checked, PARCELS)}.`];
  if (changed === 0) return `${parts[0]} Bez zmian.`;
  if (delivered.length > 0) {
    const verb =
      delivered.length === 1
        ? "Dotarła"
        : formOf(delivered.length, ["", "Dotarły", "Dotarło"]);
    const noun = formOf(delivered.length, [
      "zamówienie",
      "zamówienia",
      "zamówień",
    ]);
    parts.push(`${verb} ${delivered.length}: ${noun} ${delivered.join(", ")}.`);
  }
  const sent = changed - delivered.length;
  if (sent > 0) parts.push(`Nadane: ${sent}.`);
  return parts.join(" ");
}

/** "1 z 3 zwrotów", with the plural of a Polish noun. */
export const returnsCountLabel = (shown: number, total: number): string =>
  `${shown} z ${total} ${formOf(total, ["zwrotu", "zwrotów", "zwrotów"])}`;
