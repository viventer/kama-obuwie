/**
 * The data of the accepted mockup (docs/new-version/features/F11-rabaty-ilosciowe/mockup/rabaty-a.js) in the shape of
 * the contracts, planned by the real rules. For tests and for building the page only: nothing in the application may
 * import it.
 */
import type { AllegroQuantityDiscount } from "@/integrations/allegro/quantity-discounts";
import { buildTable, type PlannedOffer, planCategories } from "./plan";
import type {
  LastRun,
  QuantityDiscountCategory,
  QuantityDiscountsSettingsView,
  QuantityDiscountsTableView,
} from "./schemas";

type Row = {
  id: string;
  name: string;
  active: number;
  /** Offers in the managed discount, from the first one. */
  covered?: number;
  percentage?: number;
  manual?: { percentage: number; count: number }[];
  /** The manual discounts are managed since a click on "Przejmij". */
  takenOver?: boolean;
  excluded?: boolean;
  /** The last offers of the category. */
  skipped?: { id: string; name: string }[];
  /** Offers now in this category that are still in the discount of the given one. */
  movedFrom?: { id: string; count: number };
};

const ZONE = "Allegro: „Oferta bierze udział w Strefie Okazji”";
const CREATED = "2026-12-01T02:00:00.000Z";

// biome-ignore format: one category in a line
const usual: Row[] = [
  { id: "101", name: "Damskie › Sandały", active: 214, covered: 202 },
  { id: "102", name: "Damskie › Botki", active: 96, manual: [{ percentage: 20, count: 88 }] },
  { id: "103", name: "Dziecięce › Śniegowce", active: 18 },
  { id: "104", name: "Damskie › Baleriny", active: 41, covered: 41, excluded: true },
  { id: "105", name: "Męskie › Kapcie", active: 22 },
  { id: "106", name: "Damskie › Kozaki", active: 57, covered: 55, skipped: [{ id: "14873920115", name: "Kozaki skórzane na słupku czarne 38" }, { id: "14873920118", name: "Kozaki skórzane na słupku czarne 39" }] },
  { id: "107", name: "Damskie › Półbuty", active: 163, covered: 163 },
  { id: "108", name: "Damskie › Szpilki i czółenka", active: 88, covered: 88 },
  { id: "109", name: "Dziecięce › Sandały", active: 37, covered: 37 },
  { id: "110", name: "Męskie › Półbuty", active: 121, covered: 121 },
  { id: "111", name: "Męskie › Sandały i klapki", active: 1, covered: 1 },
  { id: "112", name: "Męskie › Sportowe", active: 74, covered: 74 },
  { id: "113", name: "Akcesoria › Wkładki", active: 9, excluded: true },
  // Not in the mockup: the other category of the manual discount of "Męskie › Kapcie" has a row too.
  { id: "114", name: "Damskie › Kapcie", active: 32 },
];
/** One manual discount on both categories of slippers, 54 offers. */
const SLIPPERS = ["105", "114"];

const change = (rows: Row[], changes: Record<string, Partial<Row>>): Row[] =>
  rows.map((row) => ({ ...row, ...changes[row.id] }));

/** After a run: every category that the run may touch is up to date. */
const settled = change(usual, {
  "101": { covered: 214 },
  "103": { covered: 18 },
  "104": { covered: undefined },
});

function table(
  rows: Row[],
  { percentage = 15, slippers = true } = {},
): QuantityDiscountsTableView {
  const offers: PlannedOffer[] = rows.flatMap((row) =>
    Array.from({ length: row.active }, (_, index) => {
      const skipped = row.skipped?.[index - row.active + row.skipped.length];
      return {
        id: skipped?.id ?? `${row.id}${String(index).padStart(5, "0")}`,
        name: skipped?.name ?? `${row.name} ${index + 1}`,
        categoryId: row.id,
      };
    }),
  );
  const idsOf = (categoryId: string) =>
    offers.filter((o) => o.categoryId === categoryId).map(({ id }) => id);

  const discounts: AllegroQuantityDiscount[] = [];
  const add = (
    id: string,
    offerIds: string[],
    percentage: number,
    kind: AllegroQuantityDiscount["kind"] = "cross",
  ) => {
    discounts.push({
      id,
      kind,
      percentage,
      forEachQuantity: 2,
      offerIds,
      createdAt: CREATED,
      suspended: kind === "cross" && offerIds.length < 2,
    });
    return id;
  };

  const categories: QuantityDiscountCategory[] = rows.map((row) => {
    const promotionIds: string[] = [];
    if (row.covered) {
      const moved = rows.flatMap(({ id, movedFrom }) =>
        movedFrom?.id === row.id ? idsOf(id).slice(-movedFrom.count) : [],
      );
      promotionIds.push(
        add(
          `managed-${row.id}`,
          [...idsOf(row.id).slice(0, row.covered), ...moved],
          row.percentage ?? 15,
        ),
      );
    }
    let next = 0;
    for (const [index, { percentage, count }] of (row.manual ?? []).entries()) {
      const id = add(
        `manual-${row.id}-${index}`,
        idsOf(row.id).slice(next, next + count),
        percentage,
        count === 1 ? "single" : "cross",
      );
      next += count;
      if (row.takenOver) promotionIds.push(id);
    }
    return {
      categoryId: row.id,
      promotionIds,
      takenOver: !!row.takenOver,
      acceptedOfferIds: [],
      skipped: (row.skipped ?? []).map(({ id }) => ({
        offerId: id,
        reason: ZONE,
      })),
      pending: null,
      updatedAt: CREATED,
    };
  });
  if (slippers) add("manual-slippers", SLIPPERS.flatMap(idsOf), 15);

  return buildTable(
    planCategories({
      settings: {
        percentage,
        excludedCategoryIds: rows
          .filter(({ excluded }) => excluded)
          .map(({ id }) => id),
      },
      categories,
      discounts,
      offers,
    }),
    new Map(rows.map(({ id, name }) => [id, name])),
  );
}

const lastRun: LastRun = {
  at: "2026-12-16T02:00:00.000Z",
  created: 0,
  rebuilt: 2,
  removed: 0,
  failed: 0,
  unchanged: 11,
  error: null,
};
const settings: QuantityDiscountsSettingsView = {
  enabled: true,
  percentage: 15,
  lastRun,
  running: false,
};
const nothingChanged = { ...lastRun, rebuilt: 0, unchanged: 13 };

const firstRun: Row[] = usual.map((row) => ({
  id: row.id,
  name: row.name,
  active: row.active,
  manual:
    row.manual ??
    (["103", "104", "113", ...SLIPPERS].includes(row.id)
      ? undefined
      : row.id === "107"
        ? [
            { percentage: 15, count: 120 },
            { percentage: 30, count: 1 },
          ]
        : [{ percentage: 15, count: Math.max(1, row.active - 6) }]),
}));

type PageView = {
  settings: QuantityDiscountsSettingsView;
  /** Null: the table is not read (still loading, or a run works). */
  table: QuantityDiscountsTableView | null;
};

export const quantityDiscountViews = {
  usualDay: { settings, table: table(usual) },
  firstRun: {
    settings: { ...settings, enabled: false, lastRun: null },
    table: table(firstRun),
  },
  /** After "Przejmij wszystkie" on `firstRun`. */
  takenOver: {
    settings: { ...settings, enabled: false, lastRun: null },
    table: table(firstRun.map((row) => ({ ...row, takenOver: !!row.manual }))),
  },
  running: { settings: { ...settings, running: true }, table: null },
  failedNight: {
    settings: {
      ...settings,
      lastRun: {
        at: "2026-12-16T02:34:00.000Z",
        created: 1,
        rebuilt: 1,
        removed: 0,
        failed: 2,
        unchanged: 9,
        error: null,
      },
    },
    table: table(
      change(settled, {
        "101": { covered: undefined },
        "110": { active: 127, covered: 121 },
      }),
    ),
  },
  /** Not in the mockup: Allegro did not answer at night, so the run stopped before any change. */
  stoppedNight: {
    settings: {
      ...settings,
      lastRun: {
        ...lastRun,
        rebuilt: 0,
        unchanged: 0,
        error: "Allegro nie odpowiedziało.",
      },
    },
    table: table(usual),
  },
  nothingToChange: {
    settings: { ...settings, lastRun: nothingChanged },
    table: table(settled),
  },
  /** After saving 20% on `usualDay`. */
  newPercentage: {
    settings: { ...settings, percentage: 20 },
    table: table(usual, { percentage: 20 }),
  },
  /** Not in the mockup, but possible: a moved offer and over 1000 offers. */
  rareActions: {
    settings,
    table: table(
      change(settled, {
        "109": { active: 39, movedFrom: { id: "101", count: 2 } },
        "112": { active: 1001, covered: 1000 },
      }),
    ),
  },
  loading: { settings, table: null },
  allegroError: {
    settings,
    table: { error: "Allegro nie odpowiedziało." },
  },
  noOffers: {
    settings: { ...settings, lastRun: nothingChanged },
    table: table([], { slippers: false }),
  },
} satisfies Record<string, PageView>;
