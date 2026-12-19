import { expect, it } from "vitest";
import type { OfferStates } from "@/modules/promotions/components/contract";
import {
  bestOffer,
  buildModels,
  filterRemaining,
  rowView,
  visibleRemaining,
} from "@/modules/promotions/components/list/model";
import {
  afterRead,
  type Choice,
  type Choices,
  chosenOffers,
  multipleSet,
  selectedOffers,
  sizeClicked,
  toggled,
  without,
  withProposals,
} from "@/modules/promotions/components/selection";
import { promotionViews } from "@/modules/promotions/fixtures";
import type { PromotionColour } from "@/modules/promotions/schemas";

import { colour, SANDALS, size, TODAY } from "./build";

const { colours } = promotionViews.list;
const colourOf = (id: string): PromotionColour => {
  const found = colours.find((c) => c.id === id);
  if (!found) throw new Error(`no colour ${id}`);
  return found;
};
const none: OfferStates = new Map();
const touched = (sizes: string[], multiple = false): Choice => ({
  sizes,
  checked: true,
  multiple,
  auto: false,
});
const offerIds = (choices: Choices, states: OfferStates = none) =>
  selectedOffers(colours, choices, states).map(({ offer }) => offer.offerId);

it("charges for exactly the offers the list shows as chosen", () => {
  // k1 has two chosen sizes, k2 one, k3 is a proposal the person unchecked.
  let choices = withProposals(new Map(), [
    { colourId: "k1", size: "38" },
    { colourId: "k2", size: "37" },
    { colourId: "k3", size: "37" },
  ]);
  choices = toggled(choices, colourOf("k3"), none, []);
  choices = new Map(choices).set("k1", {
    sizes: ["37", "38"],
    checked: true,
    multiple: true,
    auto: false,
  });

  // The row of a colour is chosen from `chosenOffers`, the page and the confirmation from `selectedOffers`.
  const shown = colours.flatMap((colour) =>
    chosenOffers(colour, choices.get(colour.id), none).map((o) => o.offerId),
  );
  expect(offerIds(choices)).toEqual(["k1-37", "k1-38", "k2-37"]);
  expect(shown).toEqual(offerIds(choices));
});

it("never selects an offer that is busy or already highlighted", () => {
  const choices = new Map([
    ["k1", touched(["37", "38", "39"], true)],
    // k18-29 is highlighted in the data.
    ["k18", touched(["29", "30"], true)],
  ]);
  const states: OfferStates = new Map([
    ["k1-37", "running"],
    ["k1-38", "needs_check"],
    ["k1-39", "succeeded"],
  ]);
  expect(offerIds(choices, states)).toEqual(["k18-30"]);
  expect(offerIds(choices, new Map([["k1-37", "data_error"]]))).toContain(
    "k1-37",
  );
});

it("keeps the choice when the data is read again", () => {
  // The first data: every proposal chosen, then the person unchecks one and picks another size elsewhere.
  let choices = withProposals(new Map(), [
    { colourId: "k1", size: "38" },
    { colourId: "k2", size: "37" },
  ]);
  choices = toggled(choices, colourOf("k1"), none, []);
  choices = sizeClicked(choices, colourOf("k2"), "38", none);

  // The next data proposes the same colours and a new one.
  const reread = withProposals(choices, [
    { colourId: "k1", size: "39" },
    { colourId: "k2", size: "40" },
    { colourId: "k3", size: "37" },
  ]);
  expect(offerIds(reread)).toEqual(["k2-38", "k3-37"]);
});

it("drops removed offers from the choice, one size at a time", () => {
  const choices = new Map([
    ["k1", touched(["37", "38"], true)],
    ["k2", touched(["37"])],
  ]);
  const left = without(choices, [
    { colourId: "k1", size: "37" },
    { colourId: "k2", size: "37" },
  ]);
  expect(offerIds(left)).toEqual(["k1-38"]);
});

it("replaces untouched proposals when new data comes and keeps what the person touched", () => {
  const first = [
    { colourId: "k1", size: "38" },
    { colourId: "k2", size: "37" },
    { colourId: "k3", size: "37" },
  ];
  let choices = withProposals(new Map(), first);
  choices = toggled(choices, colourOf("k1"), none, []); // unchecked
  choices = sizeClicked(choices, colourOf("k2"), "38", none); // another size
  const next = [
    { colourId: "k2", size: "39" },
    { colourId: "k4", size: "38" },
  ];

  // The same data read again (an action ended, a refresh polled): nothing changes.
  expect(afterRead(choices, "a", "a", next)).toBe(choices);
  // New data: k3 (untouched, no longer proposed) is gone, k4 is new, k1 and k2 stay as the person left them.
  const reread = afterRead(choices, "a", "b", next);
  expect(offerIds(reread)).toEqual(["k2-38", "k4-38"]);
  expect(reread.get("k1")?.checked).toBe(false);
});

it("shows the proposed size of an unchecked colour until another is picked", () => {
  const model = buildModels(colours, "2026-12-11").find(
    (m) => m.colour.id === "k1",
  );
  if (!model) throw new Error("no model k1");
  const best = model.scored[0];
  const sizeOf = (choice: Choice | undefined) =>
    rowView(model, choice, undefined, () => best, "39").shown.map(
      (o) => o.offer.size,
    );

  expect(sizeOf(undefined)).toEqual(["39"]);
  // Unchecked, but the person picked 37 earlier: that stays.
  expect(sizeOf({ ...touched(["37"]), checked: false })).toEqual(["37"]);
});

it('keeps one size when "Kilka rozmiarów" is switched off, also when the other is busy', () => {
  const choices = new Map([["k1", touched(["37", "38"], true)]]);
  const rank = (size: string) => Number(size);
  const states: OfferStates = new Map([["k1-37", "running"]]);
  const table: [OfferStates, string[]][] = [
    [none, ["38"]],
    [states, ["38"]],
    [new Map([["k1-38", "running"]]), ["37"]],
  ];
  for (const [given, sizes] of table) {
    const off = multipleSet(choices, colourOf("k1"), false, given, rank);
    expect(off.get("k1")?.sizes).toEqual(sizes);
  }
});

it("requires a single free size to meet both filters and keeps checked exceptions visible", () => {
  const item = colour("mixed", {
    sizes: [
      size("37", 2, 0, 0, 0),
      size("38", 2, 1, 0, 0),
      size("39", 2, 0, 0, 0),
      size("40", 0, 9, 0, 0),
    ],
  });
  const models = buildModels([item], TODAY);
  const filtered = filterRemaining(models, 2, none, false);
  expect(visibleRemaining(filtered, new Set())).toHaveLength(0);
  expect(visibleRemaining(filtered, new Set(["mixed"]))).toHaveLength(1);
  expect(
    visibleRemaining(filterRemaining(models, 2, none, true), new Set()),
  ).toHaveLength(1);
  for (const state of ["running", "succeeded"] as const) {
    const states: OfferStates = new Map([["mixed:38", state]]);
    expect(
      visibleRemaining(filterRemaining(models, 1, states, false), new Set()),
    ).toHaveLength(0);
  }
  const [model] = filterRemaining(models, 1, none, false);
  const best = () => bestOffer(model, none, 1, "orders");
  expect(best().offer.size).toBe("38");
  const choice = touched(["40"]);
  expect(rowView(model, choice, none, best).shownSizes).toEqual(["40"]);
  const unchecked = { ...choice, checked: false };
  const row = rowView(model, unchecked, none, best, "40");
  expect(row.all).toHaveLength(4);
  expect(row.shownSizes).toEqual(["38"]);
  const next = toggled(
    new Map([[item.id, unchecked]]),
    item,
    none,
    row.shownSizes,
  );
  expect(
    selectedOffers([item], next, none).map(({ offer }) => offer.size),
  ).toEqual(["38"]);
});

it("keeps low scores and colours waiting for the season in the remaining list", () => {
  const sizes = ["37", "38", "39"].map((label) => size(label, 1, 0, 0, 0));
  const models = buildModels(
    [
      colour("low", { sizes, highlight: null }),
      colour("season", {
        sizes,
        highlight: null,
        createdOn: TODAY,
        category: SANDALS,
      }),
    ],
    TODAY,
  );
  expect(models[0].scored.every(({ score }) => score.score < 45)).toBe(true);
  expect(models[1].scored[0].score.waiting?.reason).toBe("season");
  expect(
    visibleRemaining(filterRemaining(models, 0, none, false), new Set()),
  ).toHaveLength(2);
});

it("never charges for multiple failed sizes just because they are displayed together", () => {
  const item = colourOf("k1");
  const next = toggled(new Map(), item, none, ["37", "38"]);
  expect(offerIds(next)).toEqual(["k1-37"]);
  const previous = new Map([
    [item.id, { ...touched(["37", "38"], true), checked: false }],
  ]);
  expect(offerIds(toggled(previous, item, none, ["37", "38"]))).toEqual([
    "k1-37",
    "k1-38",
  ]);
});
