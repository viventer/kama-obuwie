import { expect, it } from "vitest";
import type { OfferStates } from "@/modules/promotions/components/contract";
import {
  type Choices,
  chosenOffers,
  selectedOffers,
  sizeClicked,
  toggled,
  without,
  withProposals,
} from "@/modules/promotions/components/selection";
import { promotionViews } from "@/modules/promotions/fixtures";
import type { PromotionColour } from "@/modules/promotions/schemas";

const { colours } = promotionViews.list;
const colourOf = (id: string): PromotionColour => {
  const found = colours.find((c) => c.id === id);
  if (!found) throw new Error(`no colour ${id}`);
  return found;
};
const none: OfferStates = new Map();
const offerIds = (choices: Choices, states: OfferStates = none) =>
  selectedOffers(colours, choices, states).map(({ offer }) => offer.offerId);

it("charges for exactly the offers the list shows as chosen", () => {
  // k1 has two chosen sizes, k2 one, k3 is a proposal the person unchecked.
  let choices = withProposals(new Map(), [
    { colourId: "k1", size: "38" },
    { colourId: "k2", size: "37" },
    { colourId: "k3", size: "37" },
  ]);
  choices = toggled(choices, colourOf("k3"), none, undefined);
  choices = new Map(choices).set("k1", {
    sizes: ["37", "38"],
    checked: true,
    multiple: true,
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
    ["k1", { sizes: ["37", "38", "39"], checked: true, multiple: true }],
    // k18-29 is highlighted in the data.
    ["k18", { sizes: ["29", "30"], checked: true, multiple: true }],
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
  choices = toggled(choices, colourOf("k1"), none, undefined);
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
    ["k1", { sizes: ["37", "38"], checked: true, multiple: true }],
    ["k2", { sizes: ["37"], checked: true, multiple: false }],
  ]);
  const left = without(choices, [
    { colourId: "k1", size: "37" },
    { colourId: "k2", size: "37" },
  ]);
  expect(offerIds(left)).toEqual(["k1-38"]);
});
