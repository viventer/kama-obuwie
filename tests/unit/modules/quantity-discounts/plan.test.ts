import { expect, it } from "vitest";
import type { AllegroQuantityDiscount } from "@/integrations/allegro/quantity-discounts";
import {
  type CategoryPlan,
  planCategories,
} from "@/modules/quantity-discounts/plan";
import {
  type QuantityDiscountCategory,
  QuantityDiscountCategorySchema,
} from "@/modules/quantity-discounts/schemas";

type Case = {
  name: string;
  /** Active offers by category: "a1" is an offer, "1" a category. */
  offers: Record<string, string[]>;
  discounts?: AllegroQuantityDiscount[];
  documents?: QuantityDiscountCategory[];
  percentage?: number;
  excluded?: string[];
  /** Every plan in the order of execution: "category action reasons". */
  expected: string[];
  details?: (plans: CategoryPlan[]) => unknown;
  expectedDetails?: unknown;
};

const CREATED = "2026-12-10T02:00:00.000Z";
const BEFORE = "2026-12-10T01:59:30.000Z";

const discount = (
  id: string,
  offerIds: string[],
  change: Partial<AllegroQuantityDiscount> = {},
): AllegroQuantityDiscount => ({
  id,
  kind: "cross",
  percentage: 15,
  forEachQuantity: 2,
  offerIds,
  createdAt: CREATED,
  suspended: false,
  ...change,
});

const managed = (
  categoryId: string,
  promotionIds: string[],
  change: Partial<QuantityDiscountCategory> = {},
) =>
  QuantityDiscountCategorySchema.parse({
    categoryId,
    promotionIds,
    updatedAt: CREATED,
    ...change,
  });

const intent = (at: string, offerIds = ["a1", "a2", "a3"]) =>
  managed("1", ["gone"], { pending: { offerIds, percentage: 15, at } });

const summary = ({ categoryId, action }: CategoryPlan): string =>
  [
    categoryId,
    action.type,
    ...("reason" in action ? [action.reason] : []),
    ...("reasons" in action ? action.reasons : []),
  ].join(" ");

const two = ["a1", "a2"];
const many = (count: number) =>
  Array.from({ length: count }, (_, i) => `m${i}`);

const cases: Case[] = [
  {
    name: "no discount yet, and a managed id that is no longer at Allegro",
    offers: { "1": two, "2": ["b1", "b2"] },
    documents: [managed("2", ["gone"])],
    expected: ["1 create", "2 create"],
  },
  {
    name: "a new offer rebuilds only its own category",
    offers: { "1": [...two, "a3"], "2": ["b1", "b2"] },
    discounts: [discount("A", two), discount("B", ["b1", "b2"])],
    documents: [managed("1", ["A"]), managed("2", ["B"])],
    expected: ["1 rebuild new_offers", "2 none up_to_date"],
    details: ([first]) => [first.uncovered, first.owned[0].takenOver],
    expectedDetails: [["a3"], false],
  },
  {
    name: "a skipped offer does not rebuild, unless another one is new",
    offers: { "1": [...two, "a3"], "2": ["b1", "b2", "b3", "b4"] },
    discounts: [discount("A", two), discount("B", ["b1", "b2"])],
    documents: [
      managed("1", ["A"], { skipped: [{ offerId: "a3", reason: "Strefa" }] }),
      managed("2", ["B"], { skipped: [{ offerId: "b3", reason: "Strefa" }] }),
    ],
    expected: ["1 none up_to_date", "2 rebuild new_offers"],
    details: (plans) => plans.map((p) => [p.skipped, p.uncovered]),
    expectedDetails: [
      [[{ offerId: "a3", name: "Offer a3", reason: "Strefa" }], []],
      [[{ offerId: "b3", name: "Offer b3", reason: "Strefa" }], ["b4"]],
    ],
  },
  {
    name: "a new percentage rebuilds every managed discount and no manual one",
    offers: { "1": two, "2": ["b1", "b2"], "3": ["c1", "c2"] },
    discounts: [
      discount("A", two),
      discount("B", ["b1", "b2"]),
      discount("M", ["c1", "c2"]),
    ],
    documents: [managed("1", ["A"]), managed("2", ["B"])],
    percentage: 20,
    expected: ["1 rebuild percentage", "2 rebuild percentage", "3 none manual"],
  },
  {
    name: "an excluded category loses its managed discount, also without offers, and never a manual one",
    offers: { "1": two, "3": ["c1", "c2"], "4": ["d1", "d2", "d3"] },
    discounts: [
      discount("A", two),
      discount("B", [], { suspended: true }),
      discount("M", ["c1", "c2"]),
      discount("D", ["d1", "d2"]),
      discount("N", ["d3"]),
    ],
    documents: [managed("1", ["A"]), managed("2", ["B"]), managed("4", ["D"])],
    excluded: ["1", "2", "3", "4"],
    expected: ["1 remove", "2 remove", "3 none excluded", "4 remove"],
    details: (plans) => plans.some((p) => p.canTakeOver),
    expectedDetails: false,
  },
  {
    name: "manual discounts stop the category: one offer is enough, also MULTIPACK or next to a managed one",
    offers: { "1": [...two, "a3"], "2": ["b1", "b2"], "3": ["c1"] },
    discounts: [
      discount("A", two),
      discount("M", ["a3"], { kind: "single", percentage: 30 }),
      discount("N", ["b1"]),
      discount("O", ["c1", "ended"]),
    ],
    documents: [managed("1", ["A"])],
    expected: ["1 none manual", "2 none manual", "3 none manual"],
    details: (plans) => plans.map((p) => [p.canTakeOver, p.uncovered]),
    expectedDetails: [
      [true, []],
      [true, ["b2"]],
      [true, []],
    ],
  },
  {
    name: "a manual discount on several categories stops all of them and cannot be taken over",
    offers: { "1": [...two, "a3"], "2": ["b1", "b2"] },
    discounts: [discount("M", ["a1", "b1", "b2"]), discount("N", ["a2"])],
    expected: ["1 none manual", "2 none manual"],
    details: (plans) =>
      plans.map((p) => [
        p.canTakeOver,
        p.manual.map((m) => [m.offerCount, m.otherCategoryIds]),
      ]),
    expectedDetails: [
      [
        false,
        [
          [3, ["2"]],
          [1, []],
        ],
      ],
      [false, [[3, ["1"]]]],
    ],
  },
  {
    name: "fewer than two active offers keep the suspended discount, also with an empty list",
    offers: { "1": ["a1"], "3": ["c1"] },
    discounts: [
      discount("A", ["a1"], { suspended: true, percentage: 20 }),
      discount("B", [], { suspended: true }),
    ],
    documents: [managed("1", ["A"]), managed("2", ["B"])],
    expected: ["1 none too_few", "2 none too_few", "3 none too_few"],
    details: (plans) => plans.map((p) => p.owned.map((o) => o.suspended)),
    expectedDetails: [[true], [true], []],
  },
  {
    name: "over 1000 active offers are an error, exactly 1000 are not",
    offers: { "1": many(1000), "2": many(1001).map((id) => `b${id}`) },
    expected: ["1 create", "2 error too_many_offers"],
  },
  {
    name: "a take-over is rebuilt when it differs: several, another threshold, one offer",
    offers: {
      "1": two,
      "2": ["b1", "b2"],
      "3": ["c1", "c2"],
      "4": ["d1", "d2"],
    },
    discounts: [
      discount("A", ["a1"]),
      discount("B", ["a2"]),
      discount("C", ["b1", "b2"], { forEachQuantity: 3 }),
      discount("D", ["c1"], { kind: "single" }),
      discount("E", ["d1", "d2"]),
    ],
    documents: [
      managed("1", ["A", "B"], { takenOver: true }),
      managed("2", ["C"], { takenOver: true }),
      managed("3", ["D"], {
        takenOver: true,
        skipped: [{ offerId: "c2", reason: "Strefa" }],
      }),
      managed("4", ["E"], { takenOver: true }),
    ],
    expected: [
      "1 rebuild several",
      "2 rebuild threshold",
      "3 rebuild threshold",
      "4 none up_to_date",
    ],
    details: (plans) => plans.flatMap((p) => p.owned.map((o) => o.takenOver)),
    expectedDetails: [true, true, true, true, true],
  },
  {
    name: "an unknown discount that fits the intent is managed, with only some offers of the intent and a minute early",
    offers: { "1": two },
    discounts: [discount("A", two)],
    documents: [intent("2026-12-10T02:01:00.000Z")],
    expected: ["1 none up_to_date"],
    details: ([plan]) => plan.owned.map((o) => [o.id, o.takenOver]),
    expectedDetails: [["A", false]],
  },
  ...[
    discount("M", two, { percentage: 20 }),
    discount("M", [...two, "x"]),
    discount("M", two, { createdAt: "2026-12-10T01:58:29.000Z" }),
    discount("M", two, { createdAt: "2026-12-10T02:09:31.000Z" }),
    discount("M", two, { createdAt: null }),
    discount("M", two, { forEachQuantity: 3 }),
    discount("M", ["a1"], { kind: "single" }),
  ].map((manual, index) => ({
    name: `an unknown discount that does not fit the intent is manual (${index})`,
    offers: { "1": two },
    discounts: [manual],
    documents: [intent(BEFORE)],
    expected: ["1 none manual"],
  })),
  {
    name: "a manual discount without active offers is nobody's, also next to an intent",
    offers: { "1": two },
    discounts: [discount("M", [], { suspended: true })],
    documents: [intent(BEFORE)],
    expected: ["1 create"],
  },
  {
    name: "a moved offer: the category that gives it back goes first, also in a chain",
    // z1 went from 9 to 5, y1 from 5 to 1. Category 0 is new and has nothing to do with it.
    offers: {
      "0": ["n1", "n2"],
      "1": ["a1", "a2", "y1"],
      "5": ["y2", "y3", "z1"],
      "9": ["z2", "z3"],
    },
    discounts: [
      discount("A", two),
      discount("Y", ["y1", "y2", "y3"]),
      discount("Z", ["z1", "z2", "z3"]),
    ],
    documents: [managed("1", ["A"]), managed("5", ["Y"]), managed("9", ["Z"])],
    expected: [
      "9 rebuild moved_offer",
      "5 rebuild moved_offer new_offers",
      "0 create",
      "1 rebuild new_offers",
    ],
  },
  {
    name: "a moved offer: the discount is removed when too few offers are left or the category is excluded",
    offers: { "1": ["y1", "z1", "a1"], "5": ["y2"], "9": ["z2", "z3"] },
    discounts: [discount("Y", ["y1", "y2"]), discount("Z", ["z1", "z2", "z3"])],
    documents: [managed("5", ["Y"]), managed("9", ["Z"])],
    excluded: ["9"],
    expected: ["5 remove", "9 remove", "1 create"],
  },
  {
    name: "a moved offer stays where it is when its old category has a manual discount or too many offers",
    offers: {
      "1": ["y1", "a1", "a2"],
      "2": ["b1", "b2", "y2", "a3"],
      "3": ["y3", "c1"],
      "5": ["y4", "n1"],
      "6": many(1001),
    },
    discounts: [
      discount("Y", ["y1", "y3", "y4"]),
      discount("N", ["n1"]),
      discount("X", ["y2", "m1", "m2"]),
      discount("B", ["b1", "b2"]),
    ],
    documents: [managed("2", ["B"]), managed("5", ["Y"]), managed("6", ["X"])],
    expected: [
      "1 create",
      "2 rebuild new_offers",
      "3 none too_few",
      "5 none manual",
      "6 error too_many_offers",
    ],
    details: (plans) =>
      plans.map((p) => [
        p.blocked.map((b) => `${b.offerId} in ${b.categoryId}`),
        p.uncovered.length,
      ]),
    expectedDetails: [
      [["y1 in 5"], 2],
      [["y2 in 6"], 1],
      [["y3 in 5"], 1],
      [[], 0],
      [[], 999],
    ],
  },
  {
    name: "fewer than two offers that Allegro accepts give no discount",
    offers: { "1": two, "2": ["b1", "b2", "b3"] },
    documents: [
      managed("1", [], { skipped: [{ offerId: "a2", reason: "Strefa" }] }),
      managed("2", [], { skipped: [{ offerId: "b2", reason: "Strefa" }] }),
    ],
    expected: ["1 none too_few_accepted", "2 create"],
  },
];

it("chooses what a run does with every category, in the order of the run", () => {
  for (const { name, offers, expected, details, ...input } of cases) {
    const plans = planCategories({
      settings: {
        percentage: input.percentage ?? 15,
        excludedCategoryIds: input.excluded ?? [],
      },
      categories: input.documents ?? [],
      discounts: input.discounts ?? [],
      offers: Object.entries(offers).flatMap(([categoryId, ids]) =>
        ids.map((id) => ({ id, name: `Offer ${id}`, categoryId })),
      ),
    });
    expect(plans.map(summary), name).toEqual(expected);
    expect(details?.(plans), name).toEqual(input.expectedDetails);
  }
});
