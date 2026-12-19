import type { ThreadTab } from "./schemas";

/** The fields that code fills in, and their names on the page. The text of a template holds them as `{kwota_zwrotu}`. */
export const TEMPLATE_FIELDS = {
  rozmiar: "Rozmiar",
  stan_rozmiaru: "Stan rozmiaru",
  rozmiar_docelowy: "Rozmiar docelowy",
  dlugosc_wkladki: "Długość wkładki",
  model: "Model",
  kwota_zwrotu: "Kwota zwrotu",
  kwota_do_zwrotu: "Kwota do zwrotu",
  kwota_czesciowa: "Kwota częściowa",
  data_zwrotu: "Data zwrotu",
  numer_zwrotu: "Numer zwrotu",
  numer_przesylki: "Numer przesyłki",
  sposob_odeslania: "Sposób odesłania",
  termin_decyzji: "Termin decyzji",
} as const;

export type TemplateField = keyof typeof TEMPLATE_FIELDS;

export const TAB_LABELS: Record<ThreadTab, string> = {
  MESSAGES: "Wiadomości",
  DISPUTES: "Dyskusje",
  CLAIMS: "Reklamacje",
};

/** In the order of the buttons in the editor. */
const FIELDS_OF_TAB: Record<ThreadTab, readonly TemplateField[]> = {
  MESSAGES: [
    "rozmiar",
    "stan_rozmiaru",
    "rozmiar_docelowy",
    "dlugosc_wkladki",
    "model",
    "kwota_zwrotu",
    "kwota_do_zwrotu",
    "data_zwrotu",
    "numer_zwrotu",
    "numer_przesylki",
  ],
  DISPUTES: [
    "rozmiar",
    "model",
    "kwota_zwrotu",
    "kwota_do_zwrotu",
    "data_zwrotu",
    "numer_zwrotu",
    "numer_przesylki",
    "rozmiar_docelowy",
  ],
  CLAIMS: [
    "rozmiar",
    "model",
    "kwota_zwrotu",
    "kwota_czesciowa",
    "sposob_odeslania",
    "termin_decyzji",
  ],
};

/** The fields a template may use: those that work in every tab of the template. */
export const templateFieldsOf = ([
  first,
  ...others
]: readonly ThreadTab[]): TemplateField[] =>
  first
    ? FIELDS_OF_TAB[first].filter((field) =>
        others.every((tab) => FIELDS_OF_TAB[tab].includes(field)),
      )
    : [];

/**
 * Why the text of a variant cannot be saved, as the editor shows it, or null (K15). The editor calls it before saving and
 * the server again.
 */
export function variantTextProblem(
  text: string,
  tabs: readonly ThreadTab[],
): string | null {
  if (!text.trim()) return "Wpisz tekst wariantu.";
  const allowed: readonly string[] = templateFieldsOf(tabs);
  const used = [...text.matchAll(/\{([^{}]*)\}/g)].map(([, field]) => field);
  const wrong = [...new Set(used)].filter((field) => !allowed.includes(field));
  if (!wrong.length) return null;

  const isField = (field: string) => Object.hasOwn(TEMPLATE_FIELDS, field);
  const list = (fields: string[]) =>
    fields.map((field) => `{${field}}`).join(", ");
  const unknown = wrong.filter((field) => !isField(field));
  const notInEveryTab = wrong.filter(isField);
  return [
    unknown.length && `Nieznane pole ${list(unknown)}.`,
    notInEveryTab.length &&
      `Pole ${list(notInEveryTab)} nie działa we wszystkich zakładkach szablonu (${tabs.map((tab) => TAB_LABELS[tab]).join(", ")}).`,
    "Usuń je albo wstaw pole z listy poniżej. Bez tego nie zapiszemy.",
  ]
    .filter(Boolean)
    .join(" ");
}

/**
 * The fields left in a message, e.g. `["{kwota_zwrotu}"]`. A text with any of them cannot be sent (K18): the page switches
 * the button off and the service refuses.
 */
export const unfilledFields = (text: string): string[] => [
  ...new Set(text.match(/\{[a-z_]+\}/g) ?? []),
];
