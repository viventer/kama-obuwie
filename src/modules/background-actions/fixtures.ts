/**
 * The data of mockup D (mockup/f9.js and akcje-d.js) in the shape of the contract, for building and checking the tab
 * and the indicator before the engine runs. Fictional. Never imported by production code.
 *
 * `fixtureActions()` is the main list ("Wszystkie"); `FIXTURE_SCENARIOS` are the other states of the mockup.
 * Use `fixtureResponse(actions)` for a `GET /api/background-actions` body with the items of every action.
 */
import type {
  ActionItem,
  ActionState,
  ActionSummary,
  BackgroundActionsResponse,
  ItemCounts,
  ItemState,
  NumberField,
  Person,
  ResultButton,
} from "@/server/background-actions/types";

export const FIXTURE_VIEWER: Person = { id: "user-me", name: "Marta" };
const ANNA: Person = { id: "user-anna", name: "Anna" };
const KASIA: Person = { id: "user-kasia", name: "Kasia" };
const SYSTEM: Person = { id: "system", name: "System" };

export const FIXTURE_LABELS: Record<string, string> = {
  listing: "Wystawianie",
  "background-removal": "Usuwanie tła",
  promotions: "Wyróżnienia",
  labels: "Etykiety",
  bundles: "Zestawy",
  prices: "Zmiana cen",
  system: "Zadania automatyczne",
};

/** Warsaw time on the day of the mockup (11.12.2026, UTC+1). */
const at = (day: string, time: string) =>
  Date.parse(`2026-12-${day}T${time}:00+01:00`);
const TODAY = (time: string) => at("11", time);

const LABELS_RESULT: ResultButton = {
  verb: "Pobierz",
  noun: ["etykietę", "etykiety", "etykiet"],
  href: "#",
};

const NUMBERS: Record<"labels" | "listing", NumberField> = {
  labels: {
    label: "Numer przesyłki",
    format: "24 cyfry",
    pattern: "^\\d{24}$",
    hint: "Bez numeru nie pobierzemy etykiety do druku.",
  },
  listing: {
    label: "Numer oferty",
    format: "10 lub 11 cyfr",
    pattern: "^\\d{10,11}$",
    hint: "Bez numeru oferta nie będzie połączona z modelem w panelu.",
  },
};

type ItemSeed = Omit<ActionItem, "index" | "attempts" | "updatedAt"> &
  Partial<Pick<ActionItem, "attempts" | "updatedAt">>;

const item = (
  key: string,
  name: string,
  state: ItemState,
  rest: Partial<ItemSeed> = {},
): ItemSeed => ({ key, name, state, ...rest });

const failed = (reason: string, fixLabel: string, fixKey: string) => ({
  state: "data_error" as const,
  reason,
  fix: { key: fixKey, label: fixLabel, href: "#" },
});

const ITEM_STATES: ItemState[] = [
  "waiting",
  "running",
  "retrying",
  "succeeded",
  "warning",
  "data_error",
  "transient_error",
  "needs_check",
  "skipped",
];

function countItems(items: ActionItem[]): ItemCounts {
  const counts = Object.fromEntries(
    ITEM_STATES.map((state) => [state, 0]),
  ) as ItemCounts;
  for (const { state } of items) counts[state] += 1;
  return counts;
}

/** An action with its items, numbered in order and counted. */
export type FixtureAction = { summary: ActionSummary; items: ActionItem[] };

function action(
  summary: Omit<ActionSummary, "counts" | "total" | "progressAt"> & {
    progressAt?: number;
  },
  seeds: ItemSeed[],
): FixtureAction {
  const items = seeds.map((seed, index) => ({
    attempts: ["waiting", "skipped"].includes(seed.state) ? 0 : 1,
    updatedAt: summary.startedAt,
    ...seed,
    index,
  }));
  return {
    summary: {
      progressAt: summary.finishedAt ?? summary.startedAt,
      ...summary,
      counts: countItems(items),
      total: items.length,
    },
    items,
  };
}

// Listing: per colour the sizes on Allegro and one Merchant Center entry.
const SNEAKERS = {
  czarny: ["36", "37", "38", "39", "40"],
  biały: ["36", "37", "38", "39", "40"],
  różowy: ["36", "37", "38", "39", "40"],
};

function listing(
  colours: Record<string, string[]>,
  exceptions: Record<string, Partial<ItemSeed>> = {},
  state: ItemState = "succeeded",
): ItemSeed[] {
  return Object.entries(colours).flatMap(([colour, sizes]) => [
    ...sizes.map((size) =>
      item(`${colour}-${size}`, `Rozmiar ${size}`, state, {
        group: colour,
        description: "oferta Allegro",
        ...exceptions[`${colour}-${size}`],
      }),
    ),
    item(`${colour}-gmc`, "Merchant Center", state, {
      group: colour,
      description: "wpis w Google",
      ...exceptions[`${colour}-gmc`],
    }),
  ]);
}

const orders = (
  numbers: string[],
  exceptions: Record<string, Partial<ItemSeed>> = {},
): ItemSeed[] =>
  numbers.map((number) =>
    item(number, `Zamówienie ${number}`, "succeeded", {
      description: "Paczkomat, gabaryt B",
      href: `/admin-panel/orders/${number}`,
      ...exceptions[number],
    }),
  );

const MODELS: Array<[string, string]> = [
  ["Sneakersy damskie Lavora 2214", "biały"],
  ["Botki damskie Lavora 8031", "czarny"],
  ["Trampki męskie Big Star KK174", "granatowy"],
  ["Kapcie domowe Befado 235D", "szary"],
  ["Śniegowce dziecięce Kornecki 6512", "różowy"],
  ["Półbuty męskie Wojas 10063", "brązowy"],
  ["Kozaki damskie Lavora 9120", "czarny"],
  ["Trzewiki dziecięce Bartek 11703", "granatowy"],
  ["Mokasyny damskie Lavora 4417", "beżowy"],
  ["Buty trekkingowe Alpinex 702", "zielony"],
];
const SIZES = ["37", "38", "39"];

function offers(count: number, stateOf: (i: number) => ItemState): ItemSeed[] {
  return Array.from({ length: count }, (_, i) => {
    const [model, colour] = MODELS[i % MODELS.length] ?? MODELS[0]!;
    const size = SIZES[Math.floor(i / MODELS.length) % SIZES.length];
    return item(`o${i + 1}`, model, stateOf(i), {
      description: `${colour}, rozmiar ${size}`,
    });
  });
}

const PHOTO_REASON = "Allegro odrzuciło zdjęcie główne: za mała rozdzielczość";
const PRICE_REASON = "Allegro odrzuciło cenę: nie może być niższa niż 1,00 zł";

/** "Wystawianie: Sneakersy damskie Lavora 2231" of mockup D: a shared photo error in black, three other problems. */
function sneakersListing(
  overrides: Partial<ActionSummary> = {},
  base: Record<string, Partial<ItemSeed>> = {},
): FixtureAction {
  const blackPhotos = Object.fromEntries(
    SNEAKERS.czarny.map((size) => [
      `czarny-${size}`,
      failed(PHOTO_REASON, "Popraw zdjęcia", "zdjecia-czarny"),
    ]),
  );
  return action(
    {
      id: "wyst-1",
      type: "listing",
      title: "Sneakersy damskie Lavora 2231",
      author: ANNA,
      startedAt: TODAY("10:12"),
      finishedAt: TODAY("10:16"),
      state: "failed",
      groups: ["czarny", "biały", "różowy"],
      ...overrides,
    },
    listing(SNEAKERS, {
      ...blackPhotos,
      "biały-gmc": {
        state: "transient_error",
        reason: "Google nie odpowiedziało",
        attempts: 3,
      },
      "różowy-37": {
        state: "needs_check",
        reason: "Allegro nie potwierdziło, czy oferta powstała",
        check: {
          serviceLabel: "Szukaj na Allegro",
          serviceHref: "https://allegro.pl.allegrosandbox.pl/moje-allegro",
          repeatRisk: "Jeśli oferta już istnieje, powstanie druga taka sama.",
          number: NUMBERS.listing,
        },
      },
      ...base,
    }),
  );
}

const LABEL_ORDERS = [
  "K7MPX24",
  "B4TRW94",
  "H9DQS64",
  "R3VNC84",
  "W6JYL44",
  "T2KLM71",
  "P8ZXD35",
  "N5QWE12",
  "C1HGF96",
  "M4BVR58",
  "Y7TTA20",
  "D3SKU67",
];

function labels(
  exceptions: Record<string, Partial<ItemSeed>> = {},
  overrides: Partial<ActionSummary> = {},
): FixtureAction {
  return action(
    {
      id: "etyk-1",
      type: "labels",
      title: "Etykiety InPost",
      author: FIXTURE_VIEWER,
      startedAt: TODAY("09:42"),
      finishedAt: TODAY("09:44"),
      state: "failed",
      result: LABELS_RESULT,
      ...overrides,
    },
    orders(LABEL_ORDERS, {
      H9DQS64: {
        ...failed(
          "InPost odrzucił przesyłkę: nieprawidłowy numer telefonu odbiorcy",
          "Popraw zamówienie",
          "zamowienie-H9DQS64",
        ),
        fix: {
          key: "zamowienie-H9DQS64",
          label: "Popraw zamówienie",
          href: "/admin-panel/orders/H9DQS64",
        },
      },
      N5QWE12: {
        state: "needs_check",
        reason: "InPost nie potwierdził, czy przesyłka powstała",
        check: {
          serviceLabel: "Otwórz w InPost",
          serviceHref: "https://manager.paczkomaty.pl",
          repeatRisk: "Jeśli przesyłka już istnieje, zapłacisz za drugą.",
          number: NUMBERS.labels,
        },
      },
      ...exceptions,
    }),
  );
}

function promotions(
  stateOf: (i: number) => ItemState,
  overrides: Partial<ActionSummary> = {},
): FixtureAction {
  return action(
    {
      id: "wyr-1",
      type: "promotions",
      title: "Wyróżnienia na Allegro",
      author: FIXTURE_VIEWER,
      startedAt: TODAY("10:18"),
      state: "running",
      ...overrides,
    },
    offers(30, stateOf).map((seed, i) =>
      i === 13 && seed.state === "data_error"
        ? {
            ...seed,
            ...failed(
              "Allegro odrzuciło wyróżnienie: oferta jest zakończona",
              "Otwórz ofertę",
              `oferta-${seed.key}`,
            ),
          }
        : i === 14 && seed.state === "retrying"
          ? {
              ...seed,
              reason: "Allegro nie odpowiedziało",
              attempts: 1,
              nextAttemptAt: TODAY("10:21"),
            }
          : seed,
    ),
  );
}

const PROMOTIONS_RUNNING = (i: number): ItemState =>
  i < 13
    ? "succeeded"
    : i === 13
      ? "data_error"
      : i === 14
        ? "retrying"
        : i < 18
          ? "running"
          : "waiting";

/** The main list of mockup D, in its order. */
export function fixtureActions(): FixtureAction[] {
  return [
    sneakersListing(),
    labels(),
    action(
      {
        id: "sys-1",
        type: "system",
        title: "Synchronizacja ofert z Allegro",
        author: SYSTEM,
        startedAt: at("09", "03:00"),
        finishedAt: TODAY("03:00"),
        state: "failed",
        repeats: 3,
      },
      [
        item("task", "Pobranie ofert z Allegro", "transient_error", {
          reason: "Allegro nie odpowiedziało. Trzecia noc z rzędu, od 9.12.",
          attempts: 3,
        }),
      ],
    ),
    promotions(PROMOTIONS_RUNNING),
    action(
      {
        id: "tlo-1",
        type: "background-removal",
        title: "Import zdjęć z 11.12, 4 modele",
        author: KASIA,
        startedAt: TODAY("10:15"),
        state: "running",
        groups: ["czarny", "biały"],
      },
      Array.from({ length: 46 }, (_, i) =>
        item(
          `z${i + 1}`,
          `IMG_${4120 + i}.jpg`,
          i < 31 ? "succeeded" : i < 34 ? "running" : "waiting",
          { group: i % 2 ? "biały" : "czarny" },
        ),
      ),
    ),
    action(
      {
        id: "wyst-2",
        type: "listing",
        title: "Botki damskie Lavora 8031",
        author: FIXTURE_VIEWER,
        startedAt: TODAY("09:12"),
        finishedAt: TODAY("09:15"),
        state: "succeeded",
        groups: ["czarny", "beżowy"],
      },
      listing({ czarny: ["36", "37", "38", "39"], beżowy: ["37", "38", "39"] }),
    ),
    action(
      {
        id: "wyr-2",
        type: "promotions",
        title: "Wyróżnienia na Allegro",
        author: ANNA,
        startedAt: at("10", "14:30"),
        finishedAt: at("10", "14:31"),
        state: "stopped",
        stopped: { by: ANNA, at: at("10", "14:31") },
      },
      offers(20, (i) => (i < 8 ? "succeeded" : "skipped")),
    ),
    action(
      {
        id: "ceny-1",
        type: "prices",
        title: "Zmiana cen: Kozaki damskie Lavora 9120",
        author: KASIA,
        startedAt: at("10", "12:05"),
        finishedAt: at("10", "12:06"),
        state: "succeeded",
      },
      ["36", "37", "38", "39", "40", "41"].map((size) =>
        item(`c${size}`, `Rozmiar ${size}`, "succeeded", {
          description: "249,99 zł → 229,99 zł",
        }),
      ),
    ),
    action(
      {
        id: "zest-1",
        type: "bundles",
        title: "Publikacja zestawów",
        author: ANNA,
        startedAt: at("09", "11:20"),
        finishedAt: at("09", "11:22"),
        state: "resolved",
        resolved: { by: KASIA, at: at("09", "13:02") },
      },
      offers(7, (i) => (i === 4 ? "data_error" : "succeeded")).map((seed, i) =>
        i === 4
          ? {
              ...seed,
              ...failed(
                "Allegro odrzuciło zestaw: za mało aktywnych ofert",
                "Otwórz zestaw",
                "zestaw-o5",
              ),
            }
          : seed,
      ),
    ),
    action(
      {
        id: "etyk-2",
        type: "labels",
        title: "Etykiety InPost",
        author: KASIA,
        startedAt: at("08", "10:03"),
        finishedAt: at("08", "10:05"),
        state: "succeeded",
        result: LABELS_RESULT,
      },
      orders([
        "A2PLK83",
        "F6RTY41",
        "G9MNB27",
        "J4VCX75",
        "L8QAZ19",
        "S1EDC62",
        "U5RFV38",
        "X3TGB94",
        "Z7YHN50",
      ]),
    ),
  ];
}

/** The other states of mockup D. Each returns the whole list for that state. */
export const FIXTURE_SCENARIOS: Record<string, () => FixtureAction[]> = {
  "brak akcji": () => [],
  "tylko trwające": () =>
    fixtureActions()
      .filter(({ summary }) => summary.state === "running")
      .map((entry) =>
        entry.summary.id === "wyr-1"
          ? promotions((i) => {
              const state = PROMOTIONS_RUNNING(i);
              return state === "data_error" || state === "retrying"
                ? "succeeded"
                : state;
            })
          : entry,
      ),
  "nic się nie dzieje": () =>
    fixtureActions().filter(
      ({ summary }) => !["failed", "running"].includes(summary.state),
    ),
  /** One shared reason ("cena") for every Allegro offer of the model. */
  "wspólny powód": () =>
    fixtureActions().map((entry) =>
      entry.summary.id === "wyst-1"
        ? action(
            {
              ...entry.summary,
            },
            listing(
              SNEAKERS,
              Object.fromEntries(
                Object.entries(SNEAKERS).flatMap(([colour, sizes]) =>
                  sizes.map((size) => [
                    `${colour}-${size}`,
                    failed(PRICE_REASON, "Popraw cenę", "cena"),
                  ]),
                ),
              ),
            ),
          )
        : entry,
    ),
  /** A short Allegro outage during a large action. */
  "100 nieudanych": () => [
    action(
      {
        id: "wiele",
        type: "promotions",
        title: "Wyróżnienia na Allegro",
        author: ANNA,
        startedAt: TODAY("10:05"),
        finishedAt: TODAY("10:09"),
        state: "failed",
      },
      offers(100, (i) => (i % 50 === 0 ? "data_error" : "transient_error")).map(
        (seed, i) =>
          i % 50 === 0
            ? {
                ...seed,
                ...failed(
                  "Allegro odrzuciło wyróżnienie: oferta jest zakończona",
                  "Otwórz ofertę",
                  `oferta-${seed.key}`,
                ),
              }
            : { ...seed, reason: "Allegro nie odpowiedziało", attempts: 3 },
      ),
    ),
    ...fixtureActions(),
  ],
  /** Promotion switched on, but it renews for a fee. */
  "udane z ostrzeżeniem": () => [
    action(
      {
        id: "ostrz",
        type: "promotions",
        title: "Wyróżnienia na Allegro",
        author: FIXTURE_VIEWER,
        startedAt: TODAY("09:50"),
        finishedAt: TODAY("09:51"),
        state: "failed",
      },
      offers(8, (i) => (i === 2 ? "warning" : "succeeded")).map((seed, i) =>
        i === 2
          ? {
              ...seed,
              warning: {
                text: "Włączone, ale odnowi się płatnie 21.12 za 5,90 zł",
                buttonLabel: "Ponów wyłączenie odnowienia",
              },
            }
          : seed,
      ),
    ),
    ...fixtureActions().filter(({ summary }) => summary.id !== "wyst-1"),
  ],
  /** After Anna retried: one success, one item still running in her retry, one "Wykonało się" with a number. */
  "po ponowieniu": () =>
    fixtureActions().map((entry) => {
      if (entry.summary.id === "wyst-1")
        return sneakersListing(
          {},
          {
            // "Ponów poprawione (5)" without a fix: the same result again.
            ...Object.fromEntries(
              SNEAKERS.czarny.map((size) => [
                `czarny-${size}`,
                {
                  ...failed(PHOTO_REASON, "Popraw zdjęcia", "zdjecia-czarny"),
                  retriedBy: ANNA,
                  retriedAt: TODAY("10:19"),
                },
              ]),
            ),
            "biały-gmc": {
              state: "succeeded",
              retriedBy: ANNA,
              retriedAt: TODAY("10:19"),
              result: { text: "Ponowione o 10:19" },
            },
          },
        );
      if (entry.summary.id === "etyk-1")
        return labels(
          {
            H9DQS64: {
              state: "running",
              retriedBy: ANNA,
              retriedAt: TODAY("10:19"),
              deadline: TODAY("10:24"),
            },
            N5QWE12: {
              state: "succeeded",
              confirmedBy: ANNA,
              confirmedAt: TODAY("10:18"),
              result: { text: "Numer przesyłki: 620999512345678901234567" },
            },
          },
          { state: "running", finishedAt: undefined },
        );
      return entry;
    }),
  "oznaczone jako załatwione": () =>
    fixtureActions().map((entry) =>
      entry.summary.id === "etyk-1"
        ? labels(
            {},
            {
              state: "resolved",
              resolved: { by: FIXTURE_VIEWER, at: TODAY("10:20") },
            },
          )
        : entry,
    ),
  "po zatrzymaniu": () =>
    fixtureActions().map((entry) =>
      entry.summary.id === "wyr-1"
        ? promotions(
            (i) => {
              const state = PROMOTIONS_RUNNING(i);
              return state === "running"
                ? "succeeded"
                : state === "waiting" || state === "retrying"
                  ? "skipped"
                  : state;
            },
            {
              state: "failed",
              finishedAt: TODAY("10:20"),
              stopped: { by: FIXTURE_VIEWER, at: TODAY("10:20") },
            },
          )
        : entry,
    ),
  "wystawianie trwa": () => [
    action(
      {
        id: "wyst-1",
        type: "listing",
        title: "Sneakersy damskie Lavora 2231",
        author: FIXTURE_VIEWER,
        startedAt: TODAY("10:19"),
        state: "running",
        groups: ["czarny", "biały", "różowy"],
      },
      listing(SNEAKERS).map((seed, i) => ({
        ...seed,
        state: i < 7 ? "succeeded" : i < 9 ? "running" : "waiting",
      })),
    ),
  ],
  "wystawianie udane": () => [
    action(
      {
        id: "wyst-1",
        type: "listing",
        title: "Sneakersy damskie Lavora 2231",
        author: FIXTURE_VIEWER,
        startedAt: TODAY("10:12"),
        finishedAt: TODAY("10:16"),
        state: "succeeded",
        groups: ["czarny", "biały", "różowy"],
      },
      listing(SNEAKERS),
    ),
  ],
};

/** The state an action has by the rules of spec §5.2, to check that a fixture is consistent. */
export function stateOf(entry: FixtureAction): ActionState {
  const c = entry.summary.counts;
  if (c.waiting + c.running + c.retrying > 0) return "running";
  if (entry.summary.resolved) return "resolved";
  if (c.data_error + c.transient_error + c.needs_check + c.warning > 0)
    return "failed";
  if (c.skipped > 0) return "stopped";
  return "succeeded";
}

/** A `GET /api/background-actions` body with all items of every action. */
export function fixtureResponse(
  actions: FixtureAction[] = fixtureActions(),
): BackgroundActionsResponse {
  return {
    viewerId: FIXTURE_VIEWER.id,
    actions: actions.map(({ summary }) => summary),
    items: Object.fromEntries(
      actions.map(({ summary, items }) => [summary.id, items]),
    ),
    labels: FIXTURE_LABELS,
  };
}
