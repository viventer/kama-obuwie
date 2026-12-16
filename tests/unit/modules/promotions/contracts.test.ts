import { expect, it } from "vitest";
import { promotionViews } from "@/modules/promotions/fixtures";
import {
  EnableHighlightsSchema,
  PromotionViewSchema,
} from "@/modules/promotions/schemas";

it("builds every state of the page from data that fits the contract", () => {
  for (const [state, view] of Object.entries(promotionViews)) {
    // Strict equality also finds fields that the schema does not know.
    expect(PromotionViewSchema.parse(view), state).toEqual(view);

    const offerIds = view.colours.flatMap((colour) =>
      colour.sizes.flatMap(({ offerId }) => offerId ?? []),
    );
    for (const id of [...view.proposals.fresh, ...view.proposals.proven])
      expect(offerIds, state).toContain(id);
  }
});

it("refuses to send the same offer twice in one paid action", () => {
  const input = { id: crypto.randomUUID(), offerIds: ["123", "456"] };
  expect(EnableHighlightsSchema.safeParse(input).success).toBe(true);
  expect(
    EnableHighlightsSchema.safeParse({ ...input, offerIds: ["123", "123"] })
      .success,
  ).toBe(false);
});
