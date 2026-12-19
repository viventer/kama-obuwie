/**
 * The data of the accepted mockup (docs/new-version/features/F7-wyroznienia/mockup/f7.js) in the shape of the contracts.
 * For tests and for building the page only: nothing in the application may import it.
 */
import type {
  ActionItem,
  ActionSummary,
  ItemState,
} from "@/server/background-actions/types";
import {
  type ColourHighlight,
  HIGHLIGHT_OPERATION_TYPE,
  type PromotionColour,
  type PromotionView,
} from "./schemas";

type RootCategory = NonNullable<PromotionColour["category"]>["rootCategory"];

const ended = (endedOn: string, sales: number): ColourHighlight => ({
  state: "ended",
  endedOn,
  sales,
});
const running = (endsOn: string, sales: number): ColourHighlight => ({
  state: "running",
  endsOn,
  sales,
});

/** `sizes`: "size:pairs/orders/visits/watchers". A size without pairs has no active offer. */
function colour(
  id: string,
  model: string,
  colourName: string,
  rootCategory: RootCategory,
  category: string,
  name: string,
  createdOn: string,
  highlight: ColourHighlight | null,
  sizes: string,
): PromotionColour {
  const parsed = sizes.split(" ").map((text) => {
    const [size = "", numbers = ""] = text.split(":");
    const [pairs = 0, orders = 0, visits = 0, watchers = 0] = numbers
      .split("/")
      .map(Number);
    return {
      offerId: pairs > 0 ? `${id}-${size}` : null,
      size,
      pairs,
      orders,
      visits,
      watchers,
      highlighted: `${id}-${size}` === "k18-29",
    };
  });
  const sum = (field: "orders" | "visits") =>
    parsed.reduce((total, size) => total + size[field], 0);
  return {
    id,
    model,
    name,
    ...(id === "k1" ? {} : { sku: `SKU-${id}` }),
    colour: colourName,
    imageUrl: null,
    category: { rootCategory, name: category },
    createdOn,
    orders: sum("orders"),
    visits: sum("visits"),
    highlight,
    sizes: parsed,
  };
}

// biome-ignore format: one colour in a line
const colours: PromotionColour[] = [
  colour("k1", "Lavora BL-210", "czarny", "obuwie damskie", "botki/kozaki", "Botki damskie", "2026-10-27", ended("2026-12-03", 5), "36:2/0/27/2 37:3/3/92/8 38:4/1/97/7 39:5/0/85/5 40:2/1/64/5 41:0/0/14/2"),
  colour("k2", "Lavora BL-210", "beżowy", "obuwie damskie", "botki/kozaki", "Botki damskie", "2026-10-27", ended("2026-12-03", 2), "36:1/0/30/2 37:4/2/63/6 38:3/1/69/5 39:3/0/50/3 40:0/0/11/1"),
  colour("k3", "Lavora BL-210", "brązowy", "obuwie damskie", "botki/kozaki", "Botki damskie", "2026-11-29", null, "36:2/0/17/2 37:3/1/41/3 38:3/0/41/3 39:2/0/29/3 40:1/0/17/1"),
  colour("k4", "Lavora KZ-77", "czarny", "obuwie damskie", "botki/kozaki", "Botki damskie", "2026-10-22", ended("2026-11-20", 0), "37:4/0/68/4 38:4/0/89/6 39:4/0/63/5"),
  colour("k5", "Norden TX-42", "brązowy", "obuwie męskie", "zimowe", "Buty zimowe męskie", "2026-11-11", ended("2026-12-03", 3), "41:2/0/45/3 42:1/3/90/8 43:6/0/72/4 44:3/0/48/3"),
  colour("k6", "Norden TX-42", "czarny", "obuwie męskie", "zimowe", "Buty zimowe męskie", "2026-11-11", ended("2026-11-23", 4), "41:3/1/58/5 42:4/2/89/7 43:5/2/111/8 44:2/0/65/5 45:1/0/50/3"),
  colour("k7", "Norden TX-55", "granatowy", "obuwie męskie", "zimowe", "Buty zimowe męskie", "2026-12-06", null, "41:2/0/13/1 42:3/0/19/2 43:3/0/21/2 44:2/0/15/1"),
  colour("k8", "Norden TR-18", "zielony", "obuwie męskie", "trekkingowe", "Buty trekkingowe męskie", "2026-11-06", ended("2026-12-03", 2), "41:0/1/15/2 42:3/2/65/6 43:2/1/54/4 44:0/0/10/1"),
  colour("k9", "Norden TR-18", "szary", "obuwie męskie", "trekkingowe", "Buty trekkingowe męskie", "2026-11-06", ended("2026-12-03", 2), "40:3/2/44/5 41:0/0/13/1 42:2/0/35/2 43:3/1/38/4"),
  colour("k10", "Norden TR-30", "czarny", "obuwie męskie", "trekkingowe", "Buty trekkingowe męskie", "2026-12-09", null, "41:2/0/4/0 42:3/0/7/1 43:3/0/10/1 44:2/0/7/0 45:1/0/4/1"),
  colour("k11", "Befado FL-90", "szary", "obuwie damskie", "kapcie", "Kapcie damskie", "2026-10-12", ended("2026-11-29", 0), "37:3/1/52/4 38:5/2/75/6 39:4/1/49/4"),
  colour("k12", "Befado FL-90", "różowy", "obuwie damskie", "kapcie", "Kapcie damskie", "2026-10-12", ended("2026-11-26", 6), "36:3/1/57/5 37:5/3/119/9 38:6/4/155/12 39:4/2/103/8 40:3/0/50/3"),
  colour("k13", "Befado MS-12", "brązowy", "obuwie męskie", "kapcie", "Kapcie męskie", "2026-12-08", null, "42:3/0/8/0 43:4/0/10/1 44:3/0/7/1"),
  colour("k14", "Befado MS-12", "granatowy", "obuwie męskie", "kapcie", "Kapcie męskie", "2026-12-08", null, "41:2/0/7/1 42:4/1/20/3 43:4/0/18/1 44:3/0/13/1 45:2/0/8/1"),
  colour("k15", "Befado KD-05", "czerwony", "obuwie dziecięce", "kapcie", "Kapcie dziecięce", "2026-10-02", ended("2026-11-07", 3), "26:3/0/26/2 27:4/1/47/3 28:5/2/68/6 29:3/0/35/3 30:2/0/27/2"),
  colour("k16", "Mikado SN-31", "granatowy", "obuwie dziecięce", "śniegowce", "Śniegowce dziecięce", "2026-12-02", null, "27:2/0/22/1 28:3/1/40/3 29:3/0/35/3 30:2/0/24/1"),
  colour("k17", "Mikado SN-31", "różowy", "obuwie dziecięce", "śniegowce", "Śniegowce dziecięce", "2026-12-02", null, "25:2/0/24/2 26:3/1/44/4 27:3/2/64/5 28:2/0/32/2 29:2/0/19/2"),
  colour("k18", "Mikado SN-20", "czarny", "obuwie dziecięce", "śniegowce", "Śniegowce dziecięce", "2026-11-16", running("2026-12-15", 5), "28:3/2/72/6 29:3/2/89/7 30:4/1/58/4"),
  colour("k19", "Mikado ZB-08", "zielony", "obuwie dziecięce", "zimowe", "Buty zimowe dziecięce", "2026-11-01", ended("2026-12-01", 1), "30:3/0/23/1 31:4/1/47/4 32:3/1/46/4 33:2/0/25/2"),
  colour("k20", "Mikado ZB-08", "szary", "obuwie dziecięce", "zimowe", "Buty zimowe dziecięce", "2026-11-20", null, "30:2/0/12/1 31:3/0/16/2 32:3/0/15/1 33:2/0/13/1"),
  colour("k21", "Big Star VT-11", "biały", "obuwie męskie", "sportowe", "Buty sportowe męskie", "2026-11-01", ended("2026-12-03", 1), "41:2/0/35/3 42:0/2/30/3 43:4/1/96/7 44:3/0/62/5 45:2/0/37/2"),
  colour("k22", "Big Star VT-11", "czarny", "obuwie męskie", "sportowe", "Buty sportowe męskie", "2026-11-01", ended("2026-11-11", 4), "41:3/1/64/4 42:5/2/99/8 43:4/1/116/8 44:3/0/74/4 45:1/0/57/4"),
  colour("k23", "Big Star TR-64", "czerwony", "obuwie damskie", "trampki", "Trampki damskie", "2026-07-14", ended("2026-09-27", 3), "36:3/0/20/2 37:4/1/37/4 38:5/1/41/3 39:3/0/21/2"),
  colour("k24", "Big Star TR-64", "biały", "obuwie damskie", "trampki", "Trampki damskie", "2026-07-14", ended("2026-12-05", 2), "36:2/0/39/3 37:4/1/66/5 38:5/3/101/8 39:4/1/61/5 40:2/0/40/2"),
  colour("k25", "Big Star SP-09", "szary", "obuwie damskie", "sportowe", "Buty sportowe damskie", "2026-11-27", null, "36:2/0/19/1 37:3/1/39/3 38:4/1/55/5 39:3/0/33/2 40:2/0/20/2"),
  colour("k26", "Big Star SP-09", "różowy", "obuwie damskie", "sportowe", "Buty sportowe damskie", "2026-11-27", null, "36:2/0/19/2 37:3/0/25/2 38:3/0/25/2 39:2/0/16/1"),
  colour("k27", "Kornecki PB-33", "czarny", "obuwie męskie", "półbuty", "Półbuty męskie", "2026-12-05", null, "41:2/0/8/1 42:2/0/11/1 43:2/0/11/1 44:1/0/9/1"),
  colour("k28", "Kornecki PB-21", "brązowy", "obuwie męskie", "półbuty", "Półbuty męskie", "2026-09-12", ended("2026-11-16", 1), "41:3/0/20/1 42:4/1/43/4 43:4/1/41/4 44:2/0/21/1"),
  colour("k29", "Kornecki WZ-14", "czarny", "obuwie męskie", "wizytowe", "Buty wizytowe męskie", "2026-11-25", null, "41:3/0/16/1 42:4/1/30/3 43:3/0/21/1 44:2/0/17/1"),
  colour("k30", "Kornecki WK-02", "czarny", "obuwie dziecięce", "wizytowe", "Buty wizytowe dziecięce", "2026-11-13", null, "31:2/0/7/1 32:3/0/12/1 33:3/0/11/1 34:2/0/8/1"),
  colour("k31", "Lavora CZ-18", "czarny", "obuwie damskie", "czółenka", "Czółenka damskie", "2026-10-07", ended("2026-11-27", 2), "36:2/0/38/2 37:4/1/62/5 38:4/2/69/6 39:3/0/33/2"),
  colour("k32", "Lavora CZ-18", "beżowy", "obuwie damskie", "czółenka", "Czółenka damskie", "2026-12-04", null, "36:2/0/11/1 37:3/0/16/2 38:3/0/18/1 39:2/0/12/1"),
  colour("k33", "Lavora PB-46", "granatowy", "obuwie damskie", "półbuty", "Półbuty damskie", "2026-09-22", ended("2026-11-01", 0), "36:2/0/20/2 37:3/0/27/2 38:4/1/35/3 39:3/0/17/2"),
  colour("k34", "Lavora SD-05", "beżowy", "obuwie damskie", "sandały", "Sandały damskie", "2026-06-04", ended("2026-07-24", 6), "37:4/1/21/2 38:5/0/16/1 39:4/0/13/2"),
  colour("k35", "Lavora SD-12", "złoty", "obuwie damskie", "sandały", "Sandały damskie", "2026-06-04", ended("2026-12-06", 4), "37:4/2/81/6 38:5/4/117/10 39:4/1/67/5"),
  colour("k36", "Lavora ES-03", "granatowy", "obuwie damskie", "espadryle", "Espadryle damskie", "2026-11-21", null, "37:3/0/4/1 38:3/0/5/0 39:3/0/4/1"),
  colour("k37", "Befado BS-01", "niebieski", "obuwie damskie", "klapki basenowe", "Klapki basenowe damskie", "2026-11-17", null, "36-37:3/0/5/0 38-39:4/0/8/1 40-41:3/0/6/1"),
];

// biome-ignore format: two short lists
const proposals = {
  fresh: ["k29-42", "k20-31", "k37-38-39", "k17-27", "k14-42", "k3-37", "k25-38", "k7-42", "k10-42", "k32-37", "k27-42", "k16-28"],
  proven: ["k12-38", "k6-43", "k1-38", "k35-38", "k22-42", "k15-28", "k24-38", "k31-38"],
};

const list: PromotionView = {
  date: "2026-12-11",
  data: { fetchedAt: "2026-12-11T06:10:00+01:00", ageDays: 0 },
  refresh: { status: "idle" },
  colours,
  proposals,
  warnings: { renewals: [], categoriesWithoutSeason: [], billingAccess: true },
};

/** The colours after highlights of these offers were switched on today. */
function highlight(offerIds: string[]): PromotionColour[] {
  return colours.map((item) => {
    const isOn = (offerId: string | null) =>
      offerId !== null && offerIds.includes(offerId);
    if (!item.sizes.some((size) => isOn(size.offerId))) return item;
    return {
      ...item,
      highlight: running("2026-12-21", 0),
      sizes: item.sizes.map((size) =>
        isOn(size.offerId) ? { ...size, highlighted: true } : size,
      ),
    };
  });
}

const noData: PromotionView = {
  ...list,
  data: null,
  colours: [],
  proposals: { fresh: [], proven: [] },
};
const failed: PromotionView["refresh"] = {
  status: "failed",
  failedAt: "2026-12-11T09:42:00+01:00",
  reason: "Błąd podczas pobierania ofert: brak odpowiedzi Allegro",
};
const refreshing: PromotionView["refresh"] = {
  status: "running",
  startedAt: "2026-12-11T09:42:00+01:00",
};

/** The page in every state. The choice, the filter and the windows are states of the page, not of the data. */
export const promotionViews = {
  list,
  partlyHighlighted: {
    ...list,
    colours: highlight(["k29-43", "k14-43", "k25-39"]),
  },
  neverFetched: noData,
  firstRefresh: { ...noData, refresh: refreshing },
  firstRefreshFailed: { ...noData, refresh: failed },
  refreshing: { ...list, refresh: refreshing },
  refreshFailed: { ...list, refresh: failed },
  stale: {
    ...list,
    data: { fetchedAt: "2026-12-08T06:10:00+01:00", ageDays: 3 },
  },
  noProposals: { ...list, proposals: { fresh: [], proven: [] } },
  renewals: {
    ...list,
    colours: highlight(["k6-43", "k2-37"]),
    warnings: {
      ...list.warnings,
      renewals: [
        {
          offerId: "k6-43",
          name: "Norden TX-42, czarny, rozmiar 43",
          renewsOn: "2026-12-21",
          costGrosze: 590,
          source: "panel",
        },
        {
          offerId: "k2-37",
          name: "Lavora BL-210, beżowy, rozmiar 37",
          renewsOn: "2026-12-21",
          costGrosze: null,
          source: "allegro",
        },
      ],
    },
  },
  incompleteData: {
    ...list,
    // Without a category, a date and the details of the last highlight.
    colours: colours.map((item) =>
      item.id === "k1"
        ? {
            ...item,
            category: null,
            createdOn: null,
            highlight: { state: "ended", endedOn: null, sales: null },
          }
        : item,
    ),
    warnings: {
      renewals: [],
      categoriesWithoutSeason: ["Damskie czółenka"],
      billingAccess: false,
    },
  },
} satisfies Record<string, PromotionView>;

const STARTED_AT = Date.parse("2026-12-11T09:42:00+01:00");
const sentIds = [...proposals.fresh, ...proposals.proven];

/** The background action of all proposals, as `GET /api/background-actions` returns it. */
function action(
  id: string,
  state: ActionSummary["state"],
  itemOf: (
    offerId: string,
    index: number,
  ) => Pick<ActionItem, "state"> & Partial<ActionItem>,
): { action: ActionSummary; items: ActionItem[] } {
  const items = sentIds.map((offerId, index): ActionItem => {
    const item = colours.find((c) => offerId.startsWith(`${c.id}-`));
    const size = offerId.slice(offerId.indexOf("-") + 1);
    return {
      key: offerId,
      index,
      name: `${item?.model}, ${item?.colour}, rozmiar ${size}`,
      href: `/admin-panel/offers/${item?.id}`,
      attempts: 1,
      updatedAt: STARTED_AT,
      ...itemOf(offerId, index),
    };
  });
  const count = (wanted: ItemState) =>
    items.filter((item) => item.state === wanted).length;
  return {
    items,
    action: {
      id,
      type: HIGHLIGHT_OPERATION_TYPE,
      title: "Włączanie wyróżnień",
      author: { id: "user-1", name: "Anna" },
      startedAt: STARTED_AT,
      progressAt: STARTED_AT,
      ...(state === "running" ? {} : { finishedAt: STARTED_AT + 60_000 }),
      state,
      total: items.length,
      counts: {
        waiting: count("waiting"),
        running: count("running"),
        retrying: count("retrying"),
        succeeded: count("succeeded"),
        warning: count("warning"),
        data_error: count("data_error"),
        transient_error: count("transient_error"),
        needs_check: count("needs_check"),
        skipped: count("skipped"),
      },
    },
  };
}

/** The states of the mockup screens "Włączanie" and "Wynik". */
export const highlightActions = {
  running: action("running", "running", (_, index) => ({
    state:
      index < 7
        ? "succeeded"
        : index === 7
          ? "retrying"
          : index === 8
            ? "running"
            : "waiting",
  })),
  succeeded: action("succeeded", "succeeded", () => ({ state: "succeeded" })),
  partlyFailed: action("partly-failed", "failed", (offerId) =>
    offerId === "k7-42" || offerId === "k35-38"
      ? {
          state: "transient_error",
          attempts: 3,
          reason: "Allegro nie odpowiedziało",
        }
      : { state: "succeeded" },
  ),
  expiryNotConfirmed: action("expiry-not-confirmed", "failed", (offerId) =>
    offerId === "k6-43"
      ? {
          state: "warning",
          warning: {
            text: "Włączone, ale odnowi się płatnie 21.12.2026",
            buttonLabel: "Ponów wyłączenie odnowienia",
          },
        }
      : { state: "succeeded" },
  ),
};
