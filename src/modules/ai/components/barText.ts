import { getPolandDateString } from "@/lib/datetime";
import type { AiMedia } from "@/modules/ai/hooks/proposalState";
import type { AiLimitScope, AiLimits, AiPerson } from "@/server/ai/types";

/**
 * The texts of the AI bar, word for word from F0 spec §4. Pure, so the Polish forms (month, amount, time) are checked by
 * one unit test. Dates come from the server (`AiLimits.resetsAt`), and Polish time is explicit, so the server and the
 * browser print the same.
 */

export const GENERATING_TEXT =
  "Przygotowuję propozycję. Możesz w tym czasie zająć się czymś innym.";
export const ERROR_TEXT =
  "Nie udało się wygenerować propozycji. Spróbuj ponownie.";
export const READY_TEXT = "Propozycja jest gotowa.";

/** F5 spec §4: a photo says what failed. */
export const errorText = (media: AiMedia = "text"): string =>
  media === "image"
    ? "Nie udało się wygenerować zdjęcia. Spróbuj ponownie."
    : ERROR_TEXT;

// A month alone ("na grudzień") and a month after the day ("1 stycznia").
const MONTHS = [
  "styczeń",
  "luty",
  "marzec",
  "kwiecień",
  "maj",
  "czerwiec",
  "lipiec",
  "sierpień",
  "wrzesień",
  "październik",
  "listopad",
  "grudzień",
] as const;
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

const HALF_DAY_MS = 12 * 60 * 60 * 1000;

/** Day (1–31) and month (0–11) of an instant in Poland. */
function polishDay(at: Date): { day: number; month: number } {
  const [, month, day] = getPolandDateString(at).split("-").map(Number);
  return { day, month: month - 1 };
}

/** "9,80 USD". The server sends dollars as numbers. */
export function formatUsd(amount: number): string {
  return `${amount.toFixed(2).replace(".", ",")} USD`;
}

/** "14:02", Polish time. */
export function formatPolishTime(iso: string): string {
  return new Intl.DateTimeFormat("pl-PL", {
    timeZone: "Europe/Warsaw",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  }).format(new Date(iso));
}

/** "1 stycznia" for the instant a limit is renewed. */
export function renewalDay(resetsAt: string): string {
  const { day, month } = polishDay(new Date(resetsAt));
  return `${day} ${MONTHS_OF_DAY[month]}`;
}

/**
 * The month the budget is for, as in "na grudzień": the month of the instant just before the renewal, which is
 * midnight of the first day of the next month.
 */
export function budgetMonth(companyResetsAt: string): string {
  const { month } = polishDay(
    new Date(new Date(companyResetsAt).getTime() - HALF_DAY_MS),
  );
  return MONTHS[month];
}

/** Images have their own texts (F5 spec §4): writing by hand is no way out for a photo. */
export function limitMessage(
  scope: AiLimitScope,
  limits: AiLimits,
  media: AiMedia = "text",
): string {
  const renewal = renewalDay(limits.resetsAt.company);
  if (media === "image") {
    if (scope === "USER")
      return "Twój dzienny limit AI jest wykorzystany. Odnowi się o północy.";
    if (scope === "IMAGES")
      return `Budżet na zdjęcia AI jest wykorzystany. Odnowi się ${renewal}. Teksty AI działają dalej.`;
    return `Miesięczny budżet AI jest wykorzystany. Odnowi się ${renewal}.`;
  }
  if (scope === "USER") {
    return "Twój dzienny limit AI jest wykorzystany. Odnowi się o północy, możesz wpisać treść ręcznie.";
  }
  return `Miesięczny budżet AI jest wykorzystany. Odnowi się ${renewal}, możesz wpisać treść ręcznie.`;
}

/** Only from 80% of the budget (of images, for an image), when the server sends the remaining amount. */
export function budgetNote(
  limits: AiLimits,
  media: AiMedia = "text",
): string | null {
  const month = budgetMonth(limits.resetsAt.company);
  if (media === "image")
    return limits.imagesRemainingUsd === null ||
      limits.imagesRemainingUsd === undefined
      ? null
      : `Budżet na zdjęcia AI na ${month}: zostało ${formatUsd(limits.imagesRemainingUsd)}.`;
  if (limits.remainingUsd === null) return null;
  return `Budżet AI na ${month}: zostało ${formatUsd(limits.remainingUsd)}.`;
}

export const fixingText = (instruction: string | null): string =>
  instruction
    ? `Poprawiam według polecenia: „${instruction}”.`
    : GENERATING_TEXT;

export const acceptedText = (accepted: { by: AiPerson; at: string }): string =>
  `Zaakceptowano ${formatPolishTime(accepted.at)}, ${accepted.by.name}`;

export const costText = (costUsd: number): string =>
  `ok. ${formatUsd(costUsd)}`;
