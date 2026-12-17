import type {
  AiLimits,
  AiPerson,
  AiProposalView,
  AiVersionView,
} from "@/server/ai/types";
import type { ErrorCode } from "@/server/errors";
import type {
  AiRulesAreaLink,
  AiRulesFieldView,
  AiRulesHistoryView,
  AiRulesPageView,
  DemoOutput,
} from "./schemas";

/**
 * Every state of the AI bar (spec §4) and of "Ustawienia › Zasady AI" (F12, mockup A) in the shape the panel reads.
 * Only server components of test pages and tests import this file, and pages pass the states in props, so they never
 * get into the browser bundle nor into production code.
 */

const ANNA: AiPerson = { id: "u-anna", name: "Anna" };
const PIOTR: AiPerson = { id: "u-piotr", name: "Piotr" };

const limits: AiLimits = {
  user: "OK",
  company: "OK",
  remainingUsd: null,
  images: "OK",
  imagesRemainingUsd: null,
  resetsAt: {
    user: "2026-12-15T23:00:00.000Z",
    company: "2026-12-31T23:00:00.000Z",
  },
};

const version = (
  n: number,
  text: string,
  by: AiPerson,
  instruction: string | null = null,
): AiVersionView => ({
  n,
  output: { text } satisfies DemoOutput,
  imageUrl: null,
  instruction,
  by,
  createdAt: `2026-12-15T12:0${n}:00.000Z`,
});

const versions = [
  version(1, "Sandały damskie na słupku, złote, z zapięciem na kostce", ANNA),
  version(2, "Złote sandały na słupku", ANNA, "krócej, bez słowa damskie"),
  version(3, "Złote sandały na stabilnym słupku, idealne na wesele", PIOTR),
];

const empty: AiProposalView = {
  subjectKey: "demo_fixture",
  state: "NONE",
  versions: [],
  current: null,
  accepted: null,
  instruction: null,
};

const proposal: AiProposalView = {
  ...empty,
  state: "PROPOSAL",
  versions,
  current: 3,
};

export const proposalFixtures: Array<{
  name: string;
  proposal: AiProposalView;
  limits: AiLimits;
}> = [
  { name: "Brak", proposal: empty, limits },
  {
    name: "Generowanie, pierwsza wersja",
    proposal: { ...empty, state: "GENERATING" },
    limits,
  },
  {
    name: "Generowanie ponownie",
    proposal: { ...proposal, state: "GENERATING" },
    limits,
  },
  {
    name: "Poprawka",
    proposal: {
      ...proposal,
      state: "FIXING",
      instruction: "krócej, bez słowa damskie",
    },
    limits,
  },
  { name: "Propozycja, 3 wersje", proposal, limits },
  {
    name: "Zaakceptowane",
    proposal: {
      ...proposal,
      state: "ACCEPTED",
      current: 2,
      accepted: {
        n: 2,
        by: ANNA,
        at: "2026-12-15T13:02:00.000Z",
        edited: false,
      },
    },
    limits,
  },
  {
    name: "Błąd bez wersji",
    proposal: { ...empty, state: "ERROR" },
    limits,
  },
  {
    name: "Błąd, są wcześniejsze wersje",
    proposal: { ...proposal, state: "ERROR" },
    limits,
  },
  {
    name: "Limit osoby",
    proposal,
    limits: { ...limits, user: "LIMIT" },
  },
  {
    name: "Limit firmy",
    proposal: empty,
    limits: { ...limits, company: "LIMIT", remainingUsd: 0 },
  },
  {
    name: "Budżet 80%",
    proposal: empty,
    limits: { ...limits, remainingUsd: 9.8 },
  },
];

// ---------- "Ustawienia › Zasady AI" (F12): the states of mockup A ----------

/**
 * One state of the screen: the view from the server and what the person has done on top of it. `values` are the fields
 * that differ from `view`; `error` is a refused save as the action returns it (CONFLICT: someone saved meanwhile).
 */
export type AiRulesScreenFixture = {
  name: string;
  view: AiRulesPageView;
  values?: Record<string, string>;
  note?: string;
  saving?: boolean;
  error?: { code: ErrorCode | "INTERNAL"; message: string };
  /** The notification (sonner) on the screen. */
  toast?: string;
  /** The open history panel: the list, or the comparison when `compare` is set. */
  history?: AiRulesHistoryView;
  /** The confirmation of "Przywróć" for this version, over the history panel. */
  restoreVersion?: number;
};

const JAN = { name: "Jan Kowalski", at: "2026-12-17T13:02:00.000Z" };

const TITLES_CODE = `- Budowa: RODZAJ BUTA I DLA KOGO wielkimi literami (2–4 słowa, np. „KAPCIE MĘSKIE”), potem inne nazwy tego buta, potem cechy, na końcu przeznaczenie (np. „Na Prezent”, „Do Szkoły”), pora roku albo styl. Reszta tytułu zwykłymi literami, każde słowo może zaczynać się wielką.
- Najważniejsze słowa, po których kupujący szukają buta, są na początku.
- Tytuł to ciąg słów kluczowych bez przecinków i kropek, a nie zdanie.
- Inne nazwy buta („Pantofle”, „Laczki”, „Tenisówki”, „Trapery”) dodawaj, ale tylko te, które naprawdę pasują do tego rodzaju buta.
- Tytuły różnią się słowami, a nie tylko ich kolejnością. Ten sam wyraz nie powtarza się w jednym tytule.

Przykłady naszych tytułów:
KAPCIE MĘSKIE Na Prezent Bambosze Ocieplane Góralskie Polskie Ciepłe
KLAPKI DAMSKIE Na Platformie Na Co Dzień Lekkie Letnie Wygodne
TRAMPKI CHŁOPIĘCE Tenisówki Dziecięce Na Rzep Do Szkoły Lekkie Czarne
SANDAŁY DAMSKIE Na Obcasie Klocku Eleganckie Lekkie Wygodne Na Lato
BUTY ZIMOWE MĘSKIE Trapery Trekkingowe ocieplane górskie Softshell`;
const [TITLES_RULES_PART, TITLES_EXAMPLES] = TITLES_CODE.split("\n\nPrzykłady");
const TITLES_V1 = TITLES_CODE.replace(
  "Góralskie Polskie Ciepłe",
  "Góralskie Domowe Ciepłe",
);
const TITLES_V2 = `${TITLES_RULES_PART}\n- Gdy but jest sezonowy, dodaj porę roku albo okazję (Na Lato, Zimowe, Na Wesele).\n\nPrzykłady${TITLES_EXAMPLES?.replace("Góralskie Polskie Ciepłe", "Góralskie Domowe Ciepłe")}`;
const ADJECTIVES =
  "- Najwyżej dwa przymiotniki o wygodzie w jednym tytule (Wygodne, Lekkie, Miękkie).";
const TITLES_V4 = TITLES_V1.replace(
  "\n\nPrzykłady",
  `\n${ADJECTIVES}\n\nPrzykłady`,
);
const TITLES_DRAFT = TITLES_V4.replace(
  ADJECTIVES,
  `${ADJECTIVES}\n- Kolor podawaj na końcu tytułu, nie w środku.`,
);

const ALL_TEXTS_CODE = `- Pisz prosto, płynnie i konkretnie, do kupującego, w formie „Ty” albo bezosobowo. Bez nachalnych superlatywów, fałszywej pilności i porównań z konkurencją.
- Zamieniaj cechy w korzyści dla noszącego, dopasowane do rodzaju buta, sezonu i odbiorcy.
- Unikaj pustych zwrotów: „najwyższej jakości”, „wysokiej jakości materiały”, „idealny wybór”, „ponadczasowy design”.
- Bez emoji.

Przykłady zaakceptowanych tekstów. Opisują inne buty, więc nie przenoś z nich cech:

[Opis sprzedażowy: damskie czarne botki z ocieplaniem, bocznym zamkiem, bez sznurowadeł]
Nagłówek: Ciesz się komfortem w chłodniejsze dni
Zachęta: Wybierz botki, z którymi polubisz chłodniejsze dni!`;
const LONG_EXAMPLE = `

[Kozaki damskie]
Nagłówek: Elegancja na chłodne dni
Tekst: Wysoka cholewka i smukły fason sprawiają, że kozaki pasują do sukienki i do jeansów. Miękka wyściółka dba o komfort przez cały dzień w biurze i na spacerze.
Zachęta: Wybierz kozaki, które przetrwają z Tobą całą zimę!`;
const ALL_TEXTS_TOO_LONG = `${ALL_TEXTS_CODE}${LONG_EXAMPLE.repeat(40)}`.slice(
  0,
  6230,
);
const SALES_CODE = `- Nagłówek do 60 znaków. Obiecuje korzyść, która pasuje do buta, bez przesady: stonowanym botkom nie pisz „Poczuj się kobieco”.
- Jeden akapit, 3–4 zdania, około 60–90 słów, i osobny, ostatni akapit z jednym krótkim zdaniem zachęty. Nie wydłużaj tekstu na siłę.
- Zachęta pasuje do głównej korzyści. Nie kopiuj jej z przykładu.`;
const SPECIFICATION_CODE = `- Wybierz 3–6 parametrów. Najpierw marka i materiały, potem zapięcie, wysokość obcasa i cholewki, na końcu reszta.
- Pomijaj parametry, które kupującemu nic nie mówią albo powtarzają kategorię, np. płeć, rodzaj, stan, a także te z wartością „brak” albo „nie”.`;

const field = (
  key: string,
  label: string,
  hint: string,
  users: string[],
  value: string,
  defaultValue = value,
): AiRulesFieldView => ({
  key,
  label,
  hint,
  value,
  default: defaultValue,
  fromCode: false,
  users,
});

const slot = (label: string) => `‹zasady: ${label}›`;

const AREAS: AiRulesAreaLink[] = [
  { area: "parameters", name: "Parametry", version: 0 },
  { area: "titles", name: "Tytuły", version: 4 },
  { area: "descriptions", name: "Opisy", version: 2 },
  { area: "photos", name: "Zdjęcia", version: 0 },
];

const parametersView: AiRulesPageView = {
  areas: AREAS,
  area: "parameters",
  name: "Parametry",
  version: 0,
  author: null,
  fields: [
    field(
      "questions",
      "Pytania do człowieka",
      "Jak AI pisze pytania o parametry, których nie widać na zdjęciach.",
      ["Parametry z AI"],
      `- Pytania pisz prostym językiem, bez wstępów, zwrotów grzecznościowych i fachowych skrótów.
- Części buta nazywaj tak jak w sklepie: cholewka, wyściółka, wkładka, podeszwa, zapiętek.
- Przykład pytania: „Z czego jest wyściółka? Sprawdź metkę po wewnętrznej stronie buta.”`,
    ),
  ],
  fixed: [
    {
      name: "Parametry z AI (F2.parameters)",
      text: `Uzupełniasz parametry oferty buta na podstawie jego zdjęć. Odpowiadasz wyłącznie w podanym formacie.

Reguły stałe:
- Wybierasz tylko wartości z list podanych w formacie odpowiedzi.
- Reguły stałe mają pierwszeństwo przed zasadami sklepu.

Zasady sklepu:
${slot("Pytania do człowieka")}`,
    },
  ],
};

const titlesView: AiRulesPageView = {
  areas: AREAS,
  area: "titles",
  name: "Tytuły",
  version: 4,
  author: JAN,
  fields: [
    field(
      "titles",
      "Tytuły",
      "Budowa tytułu, słowa, przykłady. Długość 60–69 znaków i zakazane słowa pilnuje kod.",
      ["Tytuły z AI"],
      TITLES_V4,
      TITLES_CODE,
    ),
  ],
  fixed: [
    {
      name: "Tytuły z AI (F3.titles)",
      text: `Układasz tytuły ofert butów na Allegro dla polskiego sklepu. Piszesz wyłącznie po polsku.
Pierwszeństwo: reguły stałe, potem polecenie poprawki od użytkownika, potem zasady sklepu, na końcu wzory z podobnych ofert.

Reguły stałe:
- Podaj 8 różnych tytułów, od najlepszego.
- Tylko litery polskiego alfabetu i spacje, w razie potrzeby łącznik.

Zasady sklepu:
${slot("Tytuły")}`,
    },
  ],
};

const TEXT_USERS = [
  "Opis sprzedażowy",
  "Zalety",
  "Własna sekcja",
  "Poprawka tekstu",
];
const descriptionFixed = (name: string, id: string, label: string) => ({
  name: `${name} (${id})`,
  text: `Piszesz teksty do opisu oferty butów na Allegro dla polskiego sklepu. Piszesz wyłącznie po polsku.

Reguły stałe:
- Cechy buta bierzesz tylko z danych buta i polecenia użytkownika.
- Opis jest wspólny dla wszystkich kolorów, więc nie podajesz żadnego koloru.

Zasady sklepu:
${slot(label)}
${slot("Wszystkie teksty")}`,
});

const descriptionsView: AiRulesPageView = {
  areas: AREAS,
  area: "descriptions",
  name: "Opisy",
  version: 2,
  author: { name: "Anna Nowak", at: "2026-12-16T15:20:00.000Z" },
  fields: [
    field(
      "allTexts",
      "Wszystkie teksty",
      "Ton, zwroty do unikania i przykłady wspólne dla wszystkich tekstów opisu.",
      TEXT_USERS,
      ALL_TEXTS_CODE,
    ),
    field(
      "sales",
      "Opis sprzedażowy",
      "Długość i budowa opisu sprzedażowego.",
      ["Opis sprzedażowy"],
      SALES_CODE.replace("3–4 zdania", "2–3 zdania"),
      SALES_CODE,
    ),
    field(
      "advantages",
      "Zalety",
      "Ile zalet i jak je pisać.",
      ["Zalety"],
      `- Wszystkie znaczące zalety, bez górnej granicy, ale bez wypełniaczy.
- Opis zalety ma najwyżej 12 słów.
- Zacznij od cech, które najbardziej wyróżniają ten but. Bez zachęty na końcu.`,
    ),
    field(
      "own",
      "Własna sekcja",
      "Sekcja z Twojego polecenia.",
      ["Własna sekcja"],
      `- Nagłówek do 60 znaków, o tym, czego dotyczy polecenie.
- Najwyżej ok. 600 znaków, jeśli polecenie nie mówi inaczej.
- Zwykle 1–2 akapity. Zalety tylko wtedy, gdy polecenie prosi o listę.`,
    ),
    field(
      "rewrite",
      "Poprawka tekstu",
      "Poprawianie istniejącego tekstu według uwagi.",
      ["Poprawka tekstu"],
      "- Długość podobna do obecnej, jeśli uwaga nie mówi inaczej.",
    ),
    field(
      "specification",
      "Specyfikacja",
      "Które parametry trafiają do specyfikacji i w jakiej kolejności.",
      ["Specyfikacja"],
      SPECIFICATION_CODE,
    ),
    field(
      "questions",
      "Pytania do sprzedawcy",
      "O co AI pyta sprzedawcę, zanim napisze zalety i opis sprzedażowy.",
      ["Pytania do sprzedawcy"],
      `- Pytaj prosto i konkretnie, jak osobę, która ma but w ręku. Jedno pytanie o jedną rzecz.
- Przykłady: „Czy ocieplenie jest gęste, czy to cienka warstwa?”, „Zamsz jest naturalny czy syntetyczny?”.`,
    ),
  ],
  fixed: [
    descriptionFixed("Opis sprzedażowy", "F4.sales", "Opis sprzedażowy"),
    descriptionFixed("Zalety", "F4.advantages", "Zalety"),
    descriptionFixed("Własna sekcja", "F4.own", "Własna sekcja"),
    descriptionFixed("Poprawka tekstu", "F4.rewrite", "Poprawka tekstu"),
    {
      name: "Specyfikacja (F4.specification)",
      text: `Wybierasz parametry buta do krótkiej specyfikacji w opisie oferty i ustalasz ich kolejność, od najważniejszego dla kupującego.

Reguły stałe:
- names zawiera tylko nazwy z listy, każdą najwyżej raz, razem od 1 do 8. Wartości dopisze sklep.

Zasady sklepu:
${slot("Specyfikacja")}`,
    },
    {
      name: "Pytania do sprzedawcy (F4.questions)",
      text: `Zanim powstaną teksty opisu oferty butów, lista zalet i opis sprzedażowy, pytasz sprzedawcę o to, czego brakuje w danych. Piszesz wyłącznie po polsku.

Reguły stałe:
- Najwyżej 3 pytania, tylko o cechy tego buta, których odpowiedź zmieniłaby tekst zalet albo opisu sprzedażowego.

Zasady sklepu:
${slot("Pytania do sprzedawcy")}`,
    },
  ],
};

const titlesHistory: AiRulesHistoryView = {
  area: "titles",
  name: "Tytuły",
  current: 4,
  versions: [
    {
      version: 4,
      author: JAN,
      note: "Mniej przymiotników, inne nazwy buta tylko gdy pasują",
      changed: ["Tytuły"],
      restoredFrom: null,
    },
    {
      version: 3,
      author: { name: "Anna Nowak", at: "2026-12-17T08:40:00.000Z" },
      note: "Przywrócono wersję 1",
      changed: ["Tytuły"],
      restoredFrom: 1,
    },
    {
      version: 2,
      author: { name: "Jan Kowalski", at: "2026-12-16T17:15:00.000Z" },
      note: "Więcej słów o porze roku",
      changed: ["Tytuły"],
      restoredFrom: null,
    },
    {
      version: 1,
      author: { name: "Jan Kowalski", at: "2026-12-16T10:03:00.000Z" },
      note: "Pierwsza zmiana w panelu: bez słowa Polskie",
      changed: ["Tytuły"],
      restoredFrom: null,
    },
    { version: 0, author: null, note: null, changed: [], restoredFrom: null },
  ],
  compare: null,
};

const CONFLICT =
  "Ktoś zapisał nowszą wersję (5, Anna Nowak, 14:10). Skopiuj swoje zmiany i otwórz obszar ponownie.";

/** Area: 8 states of the mockup and the error of a save. History: 3. "Kopiuj dla agenta": 1. */
export const aiRulesFixtures: AiRulesScreenFixture[] = [
  { name: "Obszar: zapisana wersja", view: titlesView },
  { name: "Obszar: wersja z kodu", view: parametersView },
  {
    name: "Obszar: niezapisane zmiany",
    view: titlesView,
    values: { titles: TITLES_DRAFT },
    note: "Kolor na końcu",
  },
  {
    name: "Obszar: za długie pole",
    view: descriptionsView,
    values: { allTexts: ALL_TEXTS_TOO_LONG },
    error: {
      code: "INVALID",
      message: "Pole „Wszystkie teksty” ma 6230 znaków, najwyżej 6000.",
    },
  },
  {
    name: "Obszar: zapisywanie",
    view: titlesView,
    values: { titles: TITLES_DRAFT },
    note: "Kolor na końcu",
    saving: true,
  },
  {
    name: "Obszar: zapisano",
    view: {
      ...titlesView,
      areas: AREAS.map((link) =>
        link.area === "titles" ? { ...link, version: 5 } : link,
      ),
      version: 5,
      author: { name: "Jan Kowalski", at: "2026-12-17T13:31:00.000Z" },
      fields: titlesView.fields.map((titles) => ({
        ...titles,
        value: TITLES_DRAFT,
      })),
    },
    toast: "Zapisano wersję 5. Działa od następnego generowania.",
  },
  {
    name: "Obszar: konflikt",
    view: titlesView,
    values: { titles: TITLES_DRAFT },
    note: "Kolor na końcu",
    error: { code: "CONFLICT", message: CONFLICT },
  },
  {
    name: "Obszar: nowe pole z kodu",
    view: {
      ...descriptionsView,
      fields: descriptionsView.fields.map((one) =>
        one.key === "specification" ? { ...one, fromCode: true } : one,
      ),
    },
  },
  {
    name: "Obszar: błąd zapisu",
    view: titlesView,
    values: { titles: TITLES_DRAFT },
    note: "Kolor na końcu",
    error: {
      code: "INTERNAL",
      message: "Wystąpił nieoczekiwany błąd. Spróbuj ponownie.",
    },
  },
  { name: "Historia: lista", view: titlesView, history: titlesHistory },
  {
    name: "Historia: porównanie",
    view: titlesView,
    history: {
      ...titlesHistory,
      compare: {
        version: 2,
        fields: [
          {
            key: "titles",
            label: "Tytuły",
            chosen: TITLES_V2,
            current: TITLES_V4,
          },
        ],
      },
    },
  },
  {
    name: "Historia: przywróć, potwierdzenie",
    view: titlesView,
    history: titlesHistory,
    restoreVersion: 2,
  },
  {
    name: "Kopiuj dla agenta: skopiowano",
    view: titlesView,
    toast: "Skopiowano zasady obszaru „Tytuły” dla agenta. Wklej je w rozmowę.",
  },
];
