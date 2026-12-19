import { expect, it } from "vitest";
import { automationViews, bundlesViews } from "@/modules/bundles/fixtures";
import {
  BundleAutomationViewSchema,
  BundlesViewSchema,
  parsePartItemKey,
} from "@/modules/bundles/schemas";

it("builds every state of the automation from data that fits the contract", () => {
  for (const [state, view] of Object.entries(automationViews))
    expect(BundleAutomationViewSchema.parse(view), state).toEqual(view);
});

it("builds every state of the page from data that fits the contract", () => {
  for (const [state, view] of Object.entries(bundlesViews)) {
    // Strict equality also finds fields that the schema does not know.
    expect(BundlesViewSchema.parse(view), state).toEqual(view);

    const candidateKeys = view.candidates.map((candidate) => candidate.key);
    for (const { key, model, parts, slots } of view.proposals) {
      const offersOfModel = model.colours.flatMap((colour) =>
        colour.offers.map((offer) => offer.offerId),
      );
      expect(
        parts.flatMap((part) => part.offerIds),
        key,
      ).toEqual(offersOfModel);
      for (const modelKey of slots.flatMap((slot) => slot.modelKeys))
        expect(candidateKeys, key).toContain(modelKey);
    }
    const proposalKeys = view.proposals.map((proposal) => proposal.key);
    for (const itemKey of view.publishingItemKeys)
      expect(proposalKeys, state).toContain(parsePartItemKey(itemKey).key);
  }
});
