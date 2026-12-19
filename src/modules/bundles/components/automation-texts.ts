/**
 * The texts of the automation part of the page (mockup/automat-a.html). Pure: the server and the browser must write the
 * same ones, so days are read in Warsaw, `now` is the time the server read the page, and month names are our own.
 */
import { addCalendarDays, getPolandDateString } from "@/lib/datetime";
import type {
  AutomationIssue,
  AutomationRun,
  BundleAutomationView,
  SkipReason,
} from "../schemas";
import { pluralForm } from "./format";

type Forms = readonly [one: string, few: string, many: string];

/** "3 modele". */
export const countLabel = (count: number, forms: Forms): string =>
  `${count} ${pluralForm(count, forms)}`;

export const MODEL_FORMS: Forms = ["model", "modele", "modeli"];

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

const clock = new Intl.DateTimeFormat("en-GB", {
  timeZone: "Europe/Warsaw",
  hour: "2-digit",
  minute: "2-digit",
  hourCycle: "h23",
});

/** "17 grudnia", with the year when it is not this one. */
function dayName(day: string, today: string): string {
  const [year, month, date] = day.split("-").map(Number);
  const text = `${date} ${MONTHS[month - 1]}`;
  return String(year) === today.slice(0, 4) ? text : `${text} ${year}`;
}

/** "17 grudnia", the day of a failure. */
export const dayLabel = (at: string, now: number): string =>
  dayName(
    getPolandDateString(new Date(at)),
    getPolandDateString(new Date(now)),
  );

/** "Dziś o 4:00", "Wczoraj o 4:00", "12 grudnia o 4:00" in Warsaw time. */
export function whenLabel(at: string, now: number): string {
  const date = new Date(at);
  const day = getPolandDateString(date);
  const today = getPolandDateString(new Date(now));
  const label =
    day === today
      ? "Dziś"
      : day === addCalendarDays(today, -1)
        ? "Wczoraj"
        : dayName(day, today);
  const [hour, minute] = clock.format(date).split(":");
  return `${label} o ${Number(hour)}:${minute}`;
}

/** "dziś" or "jutro": the day of the next 4:00. */
export const nightWord = (nextNight: BundleAutomationView["nextNight"]) =>
  nextNight === "today" ? "dziś" : "jutro";

// ---------- The result of the last run ----------

export const SKIP_TEXT: Record<SkipReason, string> = {
  edited: "poprawiony ręcznie",
  partial: "część rozmiarów ma już Wasz zestaw",
  categories: "za mało kategorii z sezonu",
  active: "jest w innej akcji w tle",
};

/** The models left out of a run. The list of the run is cut, this number is not. */
export const skippedTotal = (run: AutomationRun): number =>
  run.skipped ? Object.values(run.skipped).reduce((sum, n) => sum + n, 0) : 0;

/** "3 pominięte modele", the button that opens the list. */
export const skippedLabel = (count: number): string =>
  countLabel(count, [
    "pominięty model",
    "pominięte modele",
    "pominiętych modeli",
  ]);

/** The issues that belong to this run. */
export const issuesOfRun = (
  run: AutomationRun | null,
  issues: AutomationIssue[] | null,
): AutomationIssue[] =>
  run && issues ? issues.filter((issue) => issue.runId === run.runId) : [];

export type LastRunText = {
  /** "Dziś o 4:00: utworzone 12, usunięte zestawy Allegro 8." */
  text: string;
  /** Nothing was created and nothing was left out: "Nie ma nowych modeli." */
  nothingNew: boolean;
  /** Models left out, for the button. */
  skipped: number;
};

/**
 * The line about the last run. A number that is not known is not written, never as 0. `failed` and `unconfirmed` are
 * told apart by the issues of this run; without them (F9 cannot be read) only the count of the run is known.
 */
export function lastRunText(
  run: AutomationRun | null,
  issues: AutomationIssue[] | null,
  when: string,
): LastRunText {
  if (!run)
    return { text: "Jeszcze nie uruchomiono.", nothingNew: false, skipped: 0 };
  // Nothing works, yet the run says it does: its numbers are not a result.
  if (run.status === "running")
    return {
      text: `${when}: uruchomienie bez wyniku.`,
      nothingNew: false,
      skipped: 0,
    };

  const ofRun = issuesOfRun(run, issues);
  const failed = ofRun.filter(({ kind }) => kind === "failed").length;
  const unconfirmed = ofRun.filter(({ kind }) => kind === "unconfirmed").length;
  // Not among the problems any more: stopped or settled by a person, or the problems cannot be read.
  const others = (run.unpublishedModels ?? 0) - failed - unconfirmed;
  const unpublished = others > 0 ? `nieopublikowane ${others}` : null;
  const changes = [
    run.created && `utworzone ${run.created}`,
    run.removed && `usunięte zestawy Allegro ${run.removed}`,
    failed > 0 && `nieudane ${failed}`,
    unconfirmed > 0 && `niepotwierdzone ${unconfirmed}`,
    unpublished,
  ].filter((part): part is string => typeof part === "string");

  const skipped = skippedTotal(run);
  if (run.status === "failed")
    return {
      text: `${when}: ${["przerwany", ...changes].join(", ")}.`,
      nothingNew: false,
      skipped,
    };
  if (changes.length > 0)
    return {
      text: `${when}: ${changes.join(", ")}.`,
      nothingNew: false,
      skipped,
    };
  if (run.created === null)
    return { text: `${when}: wynik nieznany.`, nothingNew: false, skipped };
  return {
    text: `${when}: bez zmian.`,
    nothingNew: run.status === "done" && run.skipped !== null && skipped === 0,
    skipped,
  };
}

/** Above everything after a run that failed as a whole, or null. */
export function failureText(run: AutomationRun | null): string | null {
  if (run?.status !== "failed") return null;
  const reason = run.error ?? "Przebieg został przerwany.";
  const ended = /[.!?]$/.test(reason) ? reason : `${reason}.`;
  const changed = (run.created ?? 0) > 0 || (run.removed ?? 0) > 0;
  return `Ostatni przebieg nie udał się: ${ended}${changed ? "" : " Niczego nie zmieniono."}`;
}

// ---------- Models to check ----------

/** The title of the list of models to check. `fresh`: those of the last run, the rest are older. */
export function issuesTitle(fresh: AutomationIssue[], total: number): string {
  if (fresh.length === 0)
    return `${countLabel(total, MODEL_FORMS)} ${pluralForm(total, ["wymaga", "wymagają", "wymaga"])} sprawdzenia po wcześniejszym przebiegu.`;
  const count = (kind: AutomationIssue["kind"]) =>
    fresh.filter((issue) => issue.kind === kind).length;
  const failed = count("failed");
  const unconfirmed = count("unconfirmed");
  const warning = count("warning");
  const sentences = [
    failed > 0 &&
      `Ostatni przebieg nie udał się w ${countLabel(failed, ["modelu", "modelach", "modelach"])}.`,
    unconfirmed > 0 &&
      `Ostatni przebieg nie ma potwierdzenia dla ${countLabel(unconfirmed, ["modelu", "modeli", "modeli"])}.`,
    warning > 0 &&
      `W ${countLabel(warning, ["modelu", "modelach", "modelach"])} zestaw z ostatniego przebiegu nie wyświetla się we wszystkich rozmiarach.`,
    total > fresh.length &&
      `Razem do sprawdzenia: ${countLabel(total, MODEL_FORMS)}.`,
  ];
  return sentences.filter((part) => typeof part === "string").join(" ");
}

/** What the automation does next about the model. Counted by the server, the day is the only thing added here. */
export function nextStepText(
  { next, kind }: Pick<AutomationIssue, "next" | "kind">,
  nextNight: BundleAutomationView["nextNight"],
): string {
  switch (next) {
    case "night":
      return kind === "unconfirmed"
        ? `Automat sprawdzi to ${nightWord(nextNight)} o 4:00 i w razie potrzeby utworzy zestaw.`
        : `Automat spróbuje ponownie ${nightWord(nextNight)} o 4:00.`;
    case "too_old":
      return "Model ma ponad 30 dni, więc automat już go nie ponowi.";
    case "off":
      return "Automat jest wyłączony, więc nie spróbuje ponownie.";
    case "by_hand":
      return "Część rozmiarów ma już Wasz zestaw, więc automat pomija ten model. Dokończ ręcznie na liście propozycji.";
    case "warning":
      return "Dokończ w „Akcjach w tle”.";
  }
}

/** The reasons of the model and the next step, in one paragraph. */
export const issueText = (
  issue: AutomationIssue,
  nextNight: BundleAutomationView["nextNight"],
): string => `${issue.reasons.join(" ")} ${nextStepText(issue, nextNight)}`;
