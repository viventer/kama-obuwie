import type { AiRulesAuthor } from "@/modules/ai/schemas";

/** The page checks the same limits the server names in `saveAiRules` (6000 and 200). */
export const FIELD_MAX = 6000;
export const NOTE_MAX = 200;

export const NO_RESPONSE =
  "Brak odpowiedzi serwera. Odśwież stronę i sprawdź wynik.";
export const UNEXPECTED = "Wystąpił nieoczekiwany błąd. Spróbuj ponownie.";
/** The same sentence `getAiRulesHistory` throws for a version that is not there. */
export const MISSING_VERSION = "Tej wersji zasad nie ma.";
export const COPIED_MINE =
  "Skopiowano Twoje zmiany. Otwórz obszar ponownie i wklej je.";
export const LEAVE_TITLE = "Porzucić niezapisane zmiany?";
/**
 * A link that leaves the rules page. The mockup only words the area switch
 * ("Po przejściu do innego obszaru przepadną."), which is the wrong promise here.
 */
export const LEAVE_PAGE = "Masz niezapisane zmiany. Opuścić stronę?";

const AGENT =
  "Dla agenta: zaproponuj nową treść pól. Nie powtarzaj i nie osłabiaj reguł stałych. Nowa zasada zastępuje starą na ten sam temat. Właściciel wklei treść w panelu. Gdy zmiana wymaga zmiany reguły stałej, powiedz to wprost.";

export function formatCount(length: number): string {
  return length.toLocaleString("pl-PL");
}

/** "17 grudnia, 14:02" in Europe/Warsaw. */
export function formatRulesWhen(iso: string): string {
  const date = new Date(iso);
  const day = new Intl.DateTimeFormat("pl-PL", {
    timeZone: "Europe/Warsaw",
    day: "numeric",
    month: "long",
  }).format(date);
  const time = new Intl.DateTimeFormat("pl-PL", {
    timeZone: "Europe/Warsaw",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  }).format(date);
  return `${day}, ${time}`;
}

export function versionMeta(
  version: number,
  author: AiRulesAuthor | null,
): string {
  if (version === 0 || !author) {
    return "Wersja z kodu (jeszcze nie zmieniana w panelu)";
  }
  return `Wersja ${version} · zmienił ${author.name}, ${formatRulesWhen(author.at)}`;
}

export function areaVersionLabel(version: number): string {
  return version === 0 ? "z kodu" : `wersja ${version}`;
}

export function tooLongMessage(label: string, length: number): string {
  return `Pole „${label}” ma ${formatCount(length)} znaków, najwyżej 6000.`;
}

/** "1 zadanie", "2 zadania", "5 zadań". */
export function taskCountLabel(count: number): string {
  const rest = count % 10;
  const hundred = count % 100;
  const word =
    count === 1
      ? "zadanie"
      : rest >= 2 && rest <= 4 && (hundred < 12 || hundred > 14)
        ? "zadania"
        : "zadań";
  return `${count} ${word}`;
}

export function saveStatus(input: {
  saving: boolean;
  edited: string[];
  fromCode: string[];
}): string {
  if (input.saving) return "Zapisuję…";
  const parts: string[] = [];
  if (input.edited.length > 0) {
    parts.push(`Niezapisane zmiany: ${input.edited.join(", ")}`);
  }
  if (input.fromCode.length > 0) {
    parts.push(`Nowe z kodu: ${input.fromCode.join(", ")}`);
  }
  return parts.length > 0 ? parts.join(". ") : "Brak zmian do zapisania";
}

export function fromCodeAlert(labels: string[]): string {
  const names = labels.map((label) => `Pole „${label}”`).join(", ");
  return `${names} doszło w kodzie po ostatnim zapisie. Do zapisu AI używa jego treści z kodu. Zapisz obszar, żeby trafiło do historii.`;
}

export function savedToast(version: number): string {
  return `Zapisano wersję ${version}. Działa od następnego generowania.`;
}

export function copiedToast(areaName: string): string {
  return `Skopiowano zasady obszaru „${areaName}” dla agenta. Wklej je w rozmowę.`;
}

export function restoredToast(version: number, savedAs: number): string {
  const which = version === 0 ? "wersję z kodu" : `wersję ${version}`;
  return `Przywrócono ${which} jako wersję ${savedAs}. Działa od następnego generowania.`;
}

export function versionLabel(version: number): string {
  return version === 0 ? "wersję z kodu" : `wersję ${version}`;
}

export function restoreTitle(version: number): string {
  return `Przywrócić ${versionLabel(version)}?`;
}

export function restoreButton(version: number): string {
  return `Przywróć ${versionLabel(version)}`;
}

export function restoreDescription(input: {
  version: number;
  next: number;
  areaName: string;
  between: number[];
  unsaved: boolean;
}): string {
  const source = input.version === 0 ? "z kodu" : `wersji ${input.version}`;
  let text = `Treść ${source} zapiszemy jako wersję ${input.next} obszaru „${input.areaName}”. Działa od następnego generowania, u wszystkich.`;
  const between = [...input.between].sort((left, right) => left - right);
  if (between.length > 3) {
    text += " Wszystkie wersje zostaną w historii.";
  } else if (between.length === 1) {
    text += ` Wersja ${between[0]} zostanie w historii.`;
  } else if (between.length > 1) {
    const last = between[between.length - 1];
    text += ` Wersje ${between.slice(0, -1).join(", ")} i ${last} zostaną w historii.`;
  }
  if (input.unsaved) text += " Twoje niezapisane zmiany przepadną.";
  return text;
}

export function leaveDescription(areaName: string): string {
  return `Masz niezapisane zmiany w obszarze „${areaName}”. Po przejściu do innego obszaru przepadną.`;
}

/** The conflict sentence, from the version now on the screen (spec §5). */
export function conflictNotice(
  version: number,
  author: AiRulesAuthor | null,
): string {
  const when = author ? formatRulesTime(author.at) : "";
  const detail = author
    ? `${version}, ${author.name}, ${when}`
    : String(version);
  return `Ktoś zapisał nowszą wersję (${detail}). Skopiuj swoje zmiany i otwórz obszar ponownie.`;
}

/** "14:10" in Europe/Warsaw, the same clock the server puts in a conflict. */
function formatRulesTime(iso: string): string {
  return new Intl.DateTimeFormat("pl-PL", {
    timeZone: "Europe/Warsaw",
    hour: "2-digit",
    minute: "2-digit",
  }).format(new Date(iso));
}

export function compareIntro(version: number, current: number): string {
  const which = version === 0 ? "Wersja z kodu" : `Wersja ${version}`;
  return `${which} a obecna (${current}).`;
}

export function compareHint(version: number): string {
  const removed = version === 0 ? "z kodu" : String(version);
  return `Linie z „−” są tylko w wersji ${removed}, z „+” tylko w obecnej.`;
}

export function historyTitle(version: number): string {
  return version === 0 ? "Wersja z kodu" : `Wersja ${version}`;
}

export type CopyField = {
  key: string;
  label: string;
  value: string;
  dirty: boolean;
};

/** The clipboard text of "Kopiuj dla agenta", including unsaved fields. */
export function copyForAgent(input: {
  name: string;
  version: number;
  author: AiRulesAuthor | null;
  fields: CopyField[];
  fixed: { name: string; text: string }[];
}): string {
  const head =
    input.version === 0 || !input.author
      ? "wersja z kodu"
      : `wersja ${input.version} (${input.author.name}, ${formatRulesWhen(input.author.at)})`;
  const lines = [
    `Zasady AI sklepu, obszar „${input.name}”: ${head}.`,
    "",
    AGENT,
    "",
  ];
  for (const field of input.fields) {
    const mark = field.dirty ? ", NIEZAPISANE ZMIANY" : "";
    lines.push(
      `=== Pole „${field.label}” (${field.key})${mark} ===`,
      field.value || "(puste)",
      "",
    );
  }
  for (const task of input.fixed) {
    lines.push(
      `=== Reguły stałe: ${task.name}, tylko do odczytu ===`,
      task.text,
      "",
    );
  }
  return lines.join("\n");
}

/**
 * "Kopiuj moje zmiany": one edited field is its raw text, so it pastes back into
 * the field. Several fields keep the same headings as the agent copy.
 */
export function copyMyChanges(fields: CopyField[]): string {
  const edited = fields.filter((field) => field.dirty);
  const chosen = edited.length > 0 ? edited : fields;
  const first = chosen[0];
  if (chosen.length === 1 && first) return first.value;
  return chosen
    .map(
      (field) => `=== Pole „${field.label}” (${field.key}) ===\n${field.value}`,
    )
    .join("\n\n");
}
