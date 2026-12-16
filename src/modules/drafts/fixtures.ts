/**
 * The states of the accepted mockup (switch "Stan" in docs/new-version/features/F1-wystawianie/mockup/wystawianie-d.js)
 * in the shape of the contract. For tests and the test page only: nothing else may import it.
 */
import type {
  AllegroProductParameter,
  SizingTableWithId,
} from "@/modules/catalog/schemas";
import type {
  ActionItem,
  ActionState,
  ActionSummary,
  ItemCounts,
  ItemState,
} from "@/server/background-actions/types";
import { initialDescription, SPECIFICATION_START } from "./description";
import type { ExistingModel } from "./importRules";
import { modelKey } from "./modelKey";
import type {
  CardStage,
  DraftColor,
  DraftPhotoWithId,
  DraftSection,
  DraftStage,
  DraftStock,
  ImportCard,
  ImportGroup,
  ProductDraftWithId,
} from "./schemas";
import type { FixScope } from "./stages";
import { joinColors, markStage } from "./transitions";
import type {
  DraftCardData,
  DraftListData,
  DraftPhotoView,
  DraftPublicationView,
  ImportData,
} from "./types";

const AT = "2026-12-16T10:00:00.000Z";
const ANNA = { id: "user-anna", name: "Anna" };

// ---------- Photos ----------

const HEX: Record<string, string> = {
  biały: "#f1efe9",
  czarny: "#2b2b2e",
  beżowy: "#d3bd98",
  różowy: "#e79ab4",
  granatowy: "#2f4370",
  brązowy: "#7b4f31",
  zielony: "#5d8460",
};

const drawing = (color: string, label: string): string =>
  `data:image/svg+xml,${encodeURIComponent(
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 128 128"><rect width="128" height="128" fill="#fff"/><path d="M22 86c-2-14 2-28 8-36 5 5 17 6 24 1l20 18c9 7 25 8 31 14 3 3 3 7 2 10H24z" fill="${HEX[color] ?? "#8d9096"}" stroke="#0005"/><text x="8" y="20" font-size="14">${label}</text></svg>`,
  )}`;

function photo(
  id: string,
  color: string,
  minute: number,
  change: Partial<DraftPhotoWithId> = {},
): DraftPhotoView {
  const url = drawing(color, id);
  return {
    id,
    fileName: `${id}.JPG`,
    takenAt: new Date(Date.parse(AT) + minute * 60_000).toISOString(),
    rawPath: `drafts/${id}/raw.jpg`,
    thumbPath: `drafts/${id}/thumb.jpg`,
    versions: [],
    state: "ready",
    updatedAt: AT,
    thumbUrl: change.state === "uploading" ? null : url,
    url: change.state === "uploading" ? null : url,
    ...change,
  };
}

const photosOf = (color: DraftColor | ImportGroup, start = 0) =>
  color.photoIds.map((id, index) => photo(id, color.color, start + index));

const photoIds = (prefix: string, count: number): string[] =>
  Array.from({ length: count }, (_, index) => `${prefix}-${index + 1}`);

// ---------- A draft ----------

const SIZES = ["36", "37", "38", "39", "40", "41"];

const table = (
  id: string,
  name: string,
  sizes: string[],
  allegroId?: string,
): SizingTableWithId => ({
  id,
  name,
  insoleLengths: sizes.map((size, index) => ({
    size,
    insoleLength: 23 + index * 0.5,
  })),
  sizingAccuracy: "normalna",
  ...(allegroId ? { allegroId } : {}),
});
const WOMEN = table("table-women", "Damskie 36–41", SIZES, "allegro-1");
/** Sizes with a dot and a hyphen: keys Firestore would read as paths. */
const DOUBLE = table(
  "table-double",
  "Klapki podwójne",
  ["36-37", "38-39", "40.5"],
  "allegro-2",
);
const NOT_ON_ALLEGRO = table("table-new", "Lavora trampki 36–41", SIZES);

const stock = (sizes: string[], values: Array<number | null>): DraftStock =>
  Object.fromEntries(sizes.map((size, index) => [size, values[index] ?? null]));

const color = (
  id: string,
  name: string,
  title: string,
  change: Partial<DraftColor> = {},
): DraftColor => ({
  id,
  color: name,
  photoIds: photoIds(id, 5),
  title,
  ...change,
});

const COLORS = [
  color("c-white", "biały", "Sneakersy damskie Lavora skórzane białe", {
    additionalColor: "srebrny",
  }),
  color("c-black", "czarny", "Sneakersy damskie Lavora skórzane czarne"),
  color("c-beige", "beżowy", "Sneakersy damskie Lavora skórzane beżowe", {
    shade: "kremowy",
  }),
];
const GREEN = color("c-green", "zielony", "");

const TEXTS: Record<string, string> = {
  sales:
    "<h2>Styl i wygoda na co dzień</h2><p>Sneakersy Lavora łączą skórzaną cholewkę z lekką platformą.</p>",
  specification: `${SPECIFICATION_START}<p>Materiał zewnętrzny: <strong>skóra naturalna</strong></p>`,
  advantages:
    "<h2>Najważniejsze zalety</h2><p>✅ Cholewka ze skóry naturalnej.</p><p>✅ Lekka platforma 4 cm.</p>",
};
const IMAGES: Record<string, string> = {
  sales: "1",
  specification: "4",
  advantages: "5",
};

const emptySections = (): DraftSection[] => {
  let next = 0;
  return initialDescription(() => {
    next += 1;
    return `s-${next}`;
  });
};
const writtenSections = (): DraftSection[] =>
  emptySections().map((section) =>
    section.promptId
      ? {
          ...section,
          row: {
            elementsTypes: ["image", "text"],
            elements: [
              { image: IMAGES[section.promptId] },
              { content: TEXTS[section.promptId] },
            ],
          },
        }
      : section,
  );

const PARAMETERS = {
  required: {
    "Materiał zewnętrzny": "skóra naturalna",
    "Wysokość obcasa/platformy": 4,
  },
  optional: { Płeć: ["kobieta"], Zapięcie: "sznurowane" },
};

const parameter = (
  name: string,
  required: boolean,
  values: string[],
): AllegroProductParameter => ({
  id: name,
  name,
  type: values.length > 0 ? "dictionary" : "float",
  required,
  requiredIf: null,
  displayedIf: null,
  unit: null,
  dictionary: values.map((value) => ({
    id: value,
    value,
    dependsOnValueIds: [],
  })),
  restrictions: { multipleChoices: name === "Płeć" },
});

/** Everything filled in and every stage done. */
const full: ProductDraftWithId = {
  id: "draft-lavora",
  revision: 12,
  brand: "Lavora",
  manufacturerCode: "14452",
  modelKey: modelKey("Lavora", "14452") ?? "",
  colors: COLORS,
  basics: {
    purchasePrice: 62,
    suggestedPrice: 149,
    sizingTableId: WOMEN.id,
    stockPerColor: false,
    stock: stock(SIZES, [2, 3, 0, 4, 2, 1]),
  },
  categoryId: "category-sneakers",
  parameters: PARAMETERS,
  responsibleProducer: "Wolka24Hurt.eu",
  features: ["lekkie", "na co dzień"],
  description: writtenSections(),
  descriptionBasis: { ...PARAMETERS, confirmed: true },
  offerSettings: {
    prices: { AL1: "159.00", DTC: "149.00" },
    shippingRateId: "rate-1",
    returnPolicyId: "return-1",
    impliedWarrantyId: "implied-1",
    addToMerchantCenter: true,
  },
  doneStages: ["photos", "basics", "parameters", "titles", "description"],
  colorsToCheck: {},
  updatedAt: AT,
  updatedBy: ANNA.id,
};

/** What a draft has right after its import was approved. */
const fresh: ProductDraftWithId = {
  ...full,
  revision: 1,
  colors: COLORS.map((item) => ({ ...item, title: "" })),
  basics: {
    purchasePrice: null,
    suggestedPrice: null,
    stockPerColor: false,
    stock: {},
  },
  categoryId: undefined,
  parameters: { required: {}, optional: {} },
  features: [],
  description: emptySections(),
  descriptionBasis: undefined,
  offerSettings: {
    prices: { AL1: null, DTC: null },
    addToMerchantCenter: true,
  },
  doneStages: [],
};

const without = (
  draft: ProductDraftWithId,
  ...stages: DraftStage[]
): ProductDraftWithId => ({
  ...draft,
  doneStages: draft.doneStages.filter((stage) => !stages.includes(stage)),
});
const withBasics = (
  basics: Partial<ProductDraftWithId["basics"]>,
): ProductDraftWithId =>
  without({ ...full, basics: { ...full.basics, ...basics } }, "basics");

/** Done stages before the one that is shown. */
const reached = (stage: DraftStage): ProductDraftWithId => {
  const before: Record<DraftStage, Partial<ProductDraftWithId>> = {
    photos: {},
    basics: {},
    parameters: { basics: full.basics },
    titles: {
      basics: full.basics,
      categoryId: full.categoryId,
      parameters: full.parameters,
      features: full.features,
    },
    description: {
      basics: full.basics,
      categoryId: full.categoryId,
      parameters: full.parameters,
      features: full.features,
      colors: COLORS,
    },
  };
  return {
    ...fresh,
    ...before[stage],
    revision: 5,
    doneStages: full.doneStages.slice(0, full.doneStages.indexOf(stage)),
  };
};

const lists: DraftCardData["lists"] = {
  sizingTables: [WOMEN, DOUBLE, NOT_ON_ALLEGRO],
  categories: [
    {
      id: "category-sneakers",
      name: "Sneakersy",
      rootCategory: "obuwie damskie",
      allegroCategoryId: "257933",
      variantParameters: [],
    },
  ],
  producers: [{ id: "producer-1", name: "Wolka24Hurt.eu" }],
  saleTerms: {
    shippingRates: [{ id: "rate-1", name: "Standard" }],
    returnPolicies: [{ id: "return-1", name: "14 dni" }],
    impliedWarranties: [{ id: "implied-1", name: "Reklamacje" }],
    warranties: [{ id: "warranty-1", name: "Gwarancja 12 miesięcy" }],
  },
};

function card(
  draft: ProductDraftWithId,
  change: Partial<DraftCardData> = {},
): DraftCardData {
  return {
    draft,
    photos: draft.colors.flatMap((item) => photosOf(item)),
    lock: { kind: "own" },
    lists,
    parameters: {
      categoryId: "category-sneakers",
      parameters: [
        parameter("Materiał zewnętrzny", true, ["skóra naturalna", "tkanina"]),
        parameter("Wysokość obcasa/platformy", true, []),
        parameter("Płeć", false, ["kobieta", "mężczyzna"]),
        parameter("Zapięcie", false, ["sznurowane", "rzep"]),
      ],
    },
    publication: null,
    ...change,
  };
}

/** Only a new color of a published model: the table, the parameters and the description are inherited. */
const newColor: ProductDraftWithId = {
  ...full,
  id: "draft-new-color",
  manufacturerCode: "15310",
  modelKey: modelKey("Lavora", "15310") ?? "",
  addsColorTo: "product-15310",
  colors: [{ ...GREEN, title: "Botki damskie Lavora ocieplane zielone" }],
};

const joined = (): ProductDraftWithId =>
  joinColors(full, [GREEN], {
    photos: Object.fromEntries(
      [...COLORS, GREEN]
        .flatMap(({ photoIds: ids }) => ids)
        .map((id) => [id, { state: "ready" as const }]),
    ),
    sizingTable: WOMEN,
    requiredParameters: [],
  });

const statePhotos = (
  states: Record<string, Partial<DraftPhotoWithId>>,
): DraftPhotoView[] =>
  COLORS.flatMap((item) => photosOf(item)).map((item) => ({
    ...item,
    ...states[item.id],
  }));

// ---------- Publication ----------

const NO_ITEMS: ItemCounts = {
  waiting: 0,
  running: 0,
  retrying: 0,
  succeeded: 0,
  warning: 0,
  data_error: 0,
  transient_error: 0,
  needs_check: 0,
  skipped: 0,
};
const PUBLISHED_AT = Date.parse(AT);

/** `states` in the order of the items: sizes in stock and then Merchant Center, color by color. */
function publication(
  state: ActionState,
  stateOf: (index: number) => ItemState,
  change: Partial<DraftPublicationView> = {},
): DraftPublicationView {
  const sizes = SIZES.filter((size) => (full.basics.stock[size] ?? 0) > 0);
  const items = COLORS.flatMap((item) =>
    [...sizes, "gmc"].map((size) => ({ item, size })),
  ).map(({ item, size }, index): ActionItem => {
    const itemState = stateOf(index);
    return {
      key: `offer-${item.id}:${size}`,
      index,
      name: size === "gmc" ? "Merchant Center" : `Rozmiar ${size}`,
      group: item.color,
      state: itemState,
      attempts: 1,
      updatedAt: PUBLISHED_AT,
      ...(itemState === "data_error"
        ? {
            reason: "Tytuł zawiera niedozwolony znak.",
            fix: {
              key: `title:${item.id}`,
              label: "Popraw tytuł",
              href: `/admin-panel/drafts/${full.id}?stage=titles&fix=title:${item.id}`,
            },
          }
        : {}),
      ...(itemState === "needs_check"
        ? {
            check: {
              serviceLabel: "Allegro",
              serviceHref: "https://allegro.pl.allegrosandbox.pl",
              serviceIn: "na Allegro",
              repeatRisk: "Jeśli oferta już istnieje, powstanie druga.",
            },
          }
        : {}),
    };
  });
  const counts = { ...NO_ITEMS };
  for (const item of items) counts[item.state] += 1;
  const action: ActionSummary = {
    id: "action-1",
    type: "offers.publish",
    title: "Lavora 14452",
    author: ANNA,
    startedAt: PUBLISHED_AT,
    progressAt: PUBLISHED_AT,
    state,
    counts,
    total: items.length,
    groups: COLORS.map((item) => item.color),
    // A success older than a minute, with the draft still there, is a failed closing.
    ...(state === "running"
      ? {}
      : { finishedAt: state === "succeeded" ? Date.now() : PUBLISHED_AT }),
    ...(state === "stopped" ? { stopped: { by: ANNA, at: PUBLISHED_AT } } : {}),
  };
  const isOffer = ({ key }: ActionItem) => !key.endsWith(":gmc");
  return {
    action,
    items,
    publishedOffers: items.filter(
      (item) => isOffer(item) && item.state === "succeeded",
    ).length,
    missingOffers: items
      .filter((item) => isOffer(item) && item.state !== "succeeded")
      .map(({ key }) => {
        const [offer = "", size = ""] = key.split(":");
        return { colorId: offer.replace("offer-", ""), size };
      }),
    ...change,
  };
}

const published: ProductDraftWithId = {
  ...full,
  publication: {
    productId: "product-14452",
    actionId: "action-1",
    offers: Object.fromEntries(
      COLORS.map((item, index) => [
        item.id,
        { offerId: `offer-${item.id}`, SKU: `AB1${index}` },
      ]),
    ),
  },
};
const partlyFailed = publication("failed", (index) =>
  index >= 6 && index < 11 ? "data_error" : "succeeded",
);

/** Somebody resolved the action: F9 gives it no more, and the card offers "Wznów publikację". */
const settled: DraftPublicationView = { ...partlyFailed, action: null };

// ---------- The states of the card ----------

export type CardFixture = {
  screen: string;
  state: string;
  stage: CardStage;
  data: DraftCardData;
  only?: FixScope;
  /** The proposal itself belongs to this feature, which adds it to the fixture with its subject key. */
  ai?: "F2" | "F3" | "F4" | "F5";
};

const title = (change: (item: DraftColor) => Partial<DraftColor>) =>
  without(
    {
      ...full,
      colors: full.colors.map((item) => ({ ...item, ...change(item) })),
    },
    "titles",
  );

const cardsWithAi = (
  screen: string,
  stage: "parameters" | "titles" | "description",
  ai: CardFixture["ai"],
): CardFixture[] =>
  ["Propozycja", "Brak", "Generowanie", "Błąd", "Limit"].map((state) => ({
    screen,
    state,
    stage,
    data: card(reached(stage)),
    ...(state === "Brak" ? {} : { ai }),
  }));

export const cardFixtures: CardFixture[] = [
  ...(
    [
      ["Wycięte", card(reached("photos"))],
      ["Propozycja AI", card(reached("photos"))],
      [
        "W obróbce",
        card(reached("photos"), {
          photos: statePhotos({
            "c-black-4": { state: "processing" },
            "c-black-5": { state: "processing" },
          }),
        }),
      ],
      [
        "Błąd obróbki",
        card(reached("photos"), {
          photos: statePhotos({
            "c-black-5": {
              state: "failed",
              failure: "Nie udało się znaleźć buta na zdjęciu.",
            },
          }),
        }),
      ],
      [
        "Podmienione",
        card(reached("photos"), {
          photos: statePhotos({
            "c-black-2": {
              versions: [
                { id: "cutout", path: "cutout.jpg", kind: "cutout" },
                { id: "by-hand", path: "by-hand.jpg", kind: "replaced" },
              ],
              versionId: "by-hand",
            },
          }),
        }),
      ],
      ["Dołączony kolor", card(joined())],
      ["Gotowy etap", card(markStage(reached("photos"), "photos", true))],
      [
        "Brak zdjęcia używanego w opisie",
        card({
          ...newColor,
          colors: [{ ...GREEN, photoIds: photoIds(GREEN.id, 3) }],
        }),
      ],
      [
        "Model edytowany przez kogoś innego",
        card(reached("photos"), { lock: { kind: "other", person: ANNA } }),
      ],
    ] as const
  ).map(
    ([state, data]): CardFixture => ({
      screen: "Zdjęcia",
      state,
      stage: "photos",
      data,
      ...(state === "Propozycja AI" ? { ai: "F5" } : {}),
    }),
  ),

  ...(
    [
      [
        "Brak liczby",
        withBasics({ stock: stock(SIZES, [2, 3, 0, 4, 2, null]) }),
      ],
      ["Brak tabeli", withBasics({ sizingTableId: undefined, stock: {} })],
      [
        "Rozdzielona",
        without(
          {
            ...full,
            basics: { ...full.basics, stockPerColor: true },
            colors: COLORS.map((item, index) => ({
              ...item,
              stock: stock(
                SIZES,
                index === 2 ? [2, 3, 0, 4, 0, null] : [2, 3, 0, 4, 2, 1],
              ),
            })),
          },
          "basics",
        ),
      ],
      ["Same zera", withBasics({ stock: stock(SIZES, [0, 0, 0, 0, 0, 0]) })],
      ["Dołączony kolor", joined()],
      ["Nowy kolor modelu", without(newColor, "basics")],
    ] as const
  ).map(
    ([state, draft]): CardFixture => ({
      screen: "Dane podstawowe",
      state,
      stage: "basics",
      data: card(draft),
    }),
  ),
  {
    screen: "Dane podstawowe",
    state: "Poprawka po publikacji",
    stage: "basics",
    only: "sizingTableId",
    data: card(published, { publication: partlyFailed }),
  },

  ...cardsWithAi("Parametry", "parameters", "F2"),
  ...(
    [
      ["Zaakceptowane", card(without(full, "parameters"))],
      [
        "Brak producenta",
        card(
          without({ ...full, responsibleProducer: undefined }, "parameters"),
        ),
      ],
      [
        "Lista producentów niedostępna",
        card(without(full, "parameters"), {
          lists: { ...lists, producers: null },
        }),
      ],
      [
        "Allegro nie odpowiada",
        card(without(full, "parameters"), {
          parameters: { categoryId: "category-sneakers", parameters: null },
        }),
      ],
      ["Nowy kolor modelu", card(newColor)],
    ] as const
  ).map(
    ([state, data]): CardFixture => ({
      screen: "Parametry",
      state,
      stage: "parameters",
      data,
    }),
  ),

  ...cardsWithAi("Tytuł", "titles", "F3"),
  ...(
    [
      ["Zaakceptowane", without(full, "titles")],
      ["Skopiowany", title(() => ({ title: COLORS[0]?.title }))],
      [
        "Długie nazwy rozmiarów",
        {
          ...title((item) =>
            item.id === "c-white"
              ? {
                  title:
                    "Klapki damskie Lavora skórzane białe na wysokiej platformie lekkie",
                }
              : {},
          ),
          basics: {
            ...full.basics,
            sizingTableId: DOUBLE.id,
            stock: { "36-37": 2, "38-39": 3, "40.5": 1 },
          },
        },
      ],
      [
        "Bez Merchant Center",
        without(
          {
            ...full,
            offerSettings: {
              ...full.offerSettings,
              addToMerchantCenter: false,
            },
          },
          "titles",
        ),
      ],
      [
        "Zmieniony tytuł Merchant Center",
        title((item) =>
          item.id === "c-white"
            ? { merchantTitle: "Lavora – białe sneakersy damskie ze skóry" }
            : {},
        ),
      ],
    ] as const
  ).map(
    ([state, draft]): CardFixture => ({
      screen: "Tytuł",
      state,
      stage: "titles",
      data: card(draft),
    }),
  ),
  {
    screen: "Wystawienie",
    state: "Poprawka wszystkich pól",
    stage: "publish",
    only: "all",
    data: card(published, { publication: partlyFailed }),
  },
  {
    screen: "Tytuł",
    state: "Poprawka po publikacji",
    stage: "titles",
    only: "title:c-black",
    data: card(published, { publication: partlyFailed }),
  },

  ...cardsWithAi("Opis", "description", "F4"),
  ...(
    [
      [
        "Z innego modelu",
        without(
          {
            ...full,
            description: full.description.map((section) =>
              section.promptId === "advantages"
                ? {
                    ...section,
                    foreignSpecificationOf: "Torven TR-61",
                    row: {
                      elementsTypes: ["image", "text"],
                      elements: [
                        { image: "6" },
                        {
                          content: `${TEXTS.advantages}<p>Materiał: <strong>tkanina</strong></p>`,
                        },
                      ],
                    },
                  }
                : section,
            ),
          },
          "description",
        ),
      ],
      ["Zaakceptowane", without(full, "description")],
      [
        "Zmieniony parametr",
        without(
          {
            ...full,
            parameters: {
              ...PARAMETERS,
              required: {
                ...PARAMETERS.required,
                "Materiał zewnętrzny": "skóra ekologiczna",
              },
            },
          },
          "description",
        ),
      ],
      ["Nowy kolor modelu", newColor],
    ] as const
  ).map(
    ([state, draft]): CardFixture => ({
      screen: "Opis",
      state,
      stage: "description",
      data: card(draft),
    }),
  ),

  ...(
    [
      ["Gotowe", card(full)],
      [
        "Braki",
        card({
          ...without(full, "parameters", "description"),
          parameters: {
            ...PARAMETERS,
            required: { "Materiał zewnętrzny": "skóra naturalna" },
          },
          offerSettings: {
            ...full.offerSettings,
            prices: { AL1: null, DTC: "149.00" },
          },
        }),
      ],
      [
        "Kolor z samymi zerami",
        card({
          ...full,
          basics: { ...full.basics, stockPerColor: true },
          colors: COLORS.map((item, index) => ({
            ...item,
            stock: stock(
              SIZES,
              index === 1 ? [0, 0, 0, 0, 0, 0] : [2, 3, 0, 4, 2, 1],
            ),
          })),
        }),
      ],
      [
        "Model z samymi zerami",
        card({
          ...full,
          basics: {
            ...full.basics,
            stock: stock(SIZES, [0, 0, 0, 0, 0, 0]),
          },
        }),
      ],
      [
        "Kolor czeka na model",
        card({ ...newColor, addsColorTo: undefined, waitsForDraft: full.id }),
      ],
      [
        "Tabela bez odpowiednika",
        card({
          ...full,
          basics: { ...full.basics, sizingTableId: NOT_ON_ALLEGRO.id },
        }),
      ],
      [
        "Zmiana producenta",
        card({ ...full, responsibleProducer: "Producent, którego już nie ma" }),
      ],
      ["Nowy kolor modelu", card(newColor)],
    ] as const
  ).map(
    ([state, data]): CardFixture => ({
      screen: "Wystawienie",
      state,
      stage: "publish",
      data,
    }),
  ),

  ...(
    [
      [
        "W toku",
        publication("running", (index) =>
          index < 7 ? "succeeded" : index < 9 ? "running" : "waiting",
        ),
      ],
      ["Częściowa porażka", partlyFailed],
      [
        "Wymaga sprawdzenia",
        publication("failed", (index) =>
          index === 8 ? "needs_check" : "succeeded",
        ),
      ],
      [
        "Nie wiadomo, czy oferta powstała",
        publication("failed", (index) =>
          index === 8 ? "needs_check" : "data_error",
        ),
      ],
      ["Nic się nie udało", publication("failed", () => "data_error")],
      [
        "Ponawianie",
        publication("running", (index) =>
          index >= 6 && index < 11 ? "retrying" : "succeeded",
        ),
      ],
      [
        "Zatrzymana",
        publication("stopped", (index) =>
          index < 6 ? "succeeded" : "skipped",
        ),
      ],
      ["Oznaczona jako załatwiona", settled],
      ["Sukces", publication("succeeded", () => "succeeded")],
    ] as const
  ).map(
    ([state, view]): CardFixture => ({
      screen: "Wynik",
      state,
      stage: "publish",
      data: card(published, { publication: view }),
    }),
  ),
];

// ---------- Import ----------

const group = (
  id: string,
  count: number,
  name = "",
  change: Partial<ImportGroup> = {},
): ImportGroup => ({
  id,
  color: name,
  photoIds: photoIds(id, count),
  ...change,
});
const importCard = (
  id: string,
  brand: string,
  manufacturerCode: string,
  groups: ImportGroup[],
  decision: ImportCard["decision"] = null,
): ImportCard => ({ id, brand, manufacturerCode, decision, groups });

const LAVORA = importCard("k-1", "Lavora", "14452", [
  group("g-1", 7, "biały", { additionalColor: "srebrny" }),
  group("g-2", 6, "czarny"),
]);
const MIKADO = importCard("k-2", "Mikado", "K-208", [
  group("g-3", 6, "różowy"),
]);
const raw = [7, 12, 4, 2, 6].map((count, index) =>
  importCard(`k-raw-${index}`, "", "", [group(`g-raw-${index}`, count)]),
);

export type ImportFixture = {
  state: string;
  data: ImportData;
  /** What `findExistingModels` finds, by card id. */
  existing: Record<string, ExistingModel[]>;
};

const existingModel = (
  kind: ExistingModel["kind"],
  id: string,
  brand: string,
  manufacturerCode: string,
  ...names: string[]
): ExistingModel => ({
  kind,
  id,
  modelId: id,
  brand,
  manufacturerCode,
  colors: names.map((name) => ({ color: name })),
  imageUrl: drawing(names[0] ?? "", id),
});

function importFixture(
  state: string,
  cards: ImportCard[],
  existing: ImportFixture["existing"] = {},
  change: (
    photo: DraftPhotoView,
    index: number,
  ) => Partial<DraftPhotoView> = () => ({}),
): ImportFixture {
  const groups = cards.flatMap((item) => item.groups);
  return {
    state,
    existing,
    data: {
      import: {
        id: "import-1",
        revision: 3,
        cards,
        createdAt: AT,
        createdBy: ANNA.id,
        updatedAt: AT,
        updatedBy: ANNA.id,
      },
      photos: groups
        .flatMap((item, index) => photosOf(item, index * 12))
        .map((item, index) => ({
          ...item,
          importId: "import-1",
          ...change(item, index),
        })),
      lock: { kind: "own" },
      colors: {
        colors: Object.keys(HEX),
        additionalColors: ["brak", ...Object.keys(HEX), "srebrny", "kremowy"],
        colorsWithShades: [
          { color: "beżowy", shades: ["kremowy"] },
          { color: "biały", shades: ["kremowy"] },
        ],
      },
    },
  };
}

const torven = (code: string, name: string) =>
  importCard("k-3", "Torven", code, [group("g-4", 5, name)]);
const UPLOADING = { state: "uploading", thumbUrl: null, url: null } as const;

export const importFixtures: ImportFixture[] = [
  importFixture("Po podziale", raw),
  importFixture("W trakcie", [LAVORA, ...raw.slice(2)]),
  importFixture("Wgrywanie", raw, {}, (_, index) =>
    index >= 6 ? UPLOADING : {},
  ),
  importFixture("Błąd pliku", [LAVORA, MIKADO], {}, (_, index) =>
    index === 8 ? UPLOADING : {},
  ),
  importFixture("Kod w wersji roboczej", [torven("tr 90", "brązowy"), LAVORA], {
    "k-3": [existingModel("draft", "draft-tr", "Torven", "TR-90", "czarny")],
  }),
  importFixture(
    "Ten sam kolor w wersji roboczej",
    [torven("TR-90", "czarny"), LAVORA],
    {
      "k-3": [existingModel("draft", "draft-tr", "Torven", "TR-90", "czarny")],
    },
  ),
  importFixture(
    "Ten sam kolor wystawiony",
    [
      {
        ...torven("TR-61", "brązowy"),
        decision: { kind: "join", target: "product", id: "product-tr" },
      },
    ],
    {
      "k-3": [
        existingModel("product", "product-tr", "Torven", "TR-61", "brązowy"),
      ],
    },
  ),
  importFixture("Stary produkt", [torven("TR-10", "czarny")], {
    "k-3": [existingModel("legacy", "legacy-tr", "Torven", "TR 10", "czarny")],
  }),
  importFixture("Kilka wyników", [torven("TR-61", "czarny")], {
    "k-3": [
      existingModel("product", "product-a", "Torven", "TR-61", "brązowy"),
      existingModel("product", "product-b", "Torven", "TR 61", "beżowy"),
    ],
  }),
  importFixture("Ta sama nazwa koloru", [
    {
      ...LAVORA,
      groups: [
        group("g-1", 7, "beżowy", { shade: "kremowy" }),
        group("g-2", 6, "biały", { shade: "kremowy" }),
      ],
    },
  ]),
  importFixture("Komplet danych", [LAVORA, MIKADO]),
];

// ---------- List ----------

const listItem = (
  draft: ProductDraftWithId,
  change: Partial<DraftListData["drafts"][number]> = {},
): DraftListData["drafts"][number] => ({
  draft,
  thumbUrls: draft.colors.map((item) => drawing(item.color, item.color)),
  lock: null,
  publication: null,
  ...change,
});

export const listFixtures: Array<{ state: string; data: DraftListData }> = [
  {
    state: "Lista",
    data: {
      drafts: [
        listItem({ ...fresh, id: "draft-1" }),
        listItem(
          { ...reached("titles"), id: "draft-2" },
          { lock: { kind: "other", person: ANNA } },
        ),
        listItem(joined()),
        listItem({ ...newColor, id: "draft-3" }),
        listItem(
          { ...published, id: "draft-4" },
          {
            publication: publication("running", (index) =>
              index < 7 ? "succeeded" : "waiting",
            ),
          },
        ),
        listItem(
          { ...published, id: "draft-5" },
          { publication: partlyFailed },
        ),
      ],
      imports: importFixtures.slice(1, 2).map(({ data }) => ({
        import: data.import,
        author: ANNA,
        lock: null,
        photoCount: data.photos.length,
      })),
    },
  },
  { state: "Pusty", data: { drafts: [], imports: [] } },
];
