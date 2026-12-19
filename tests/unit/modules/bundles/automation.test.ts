import { expect, it } from "vitest";
import { bundlesViews } from "@/modules/bundles/fixtures";
import {
  chooseProposals,
  editedKeys,
} from "@/modules/bundles/rules/automation";
import { listOf } from "@/modules/bundles/rules/pick";
import type { Proposal } from "@/modules/bundles/schemas";

const TODAY = "2026-12-18";
const [example] = bundlesViews.ready.proposals;

function proposal(
  name: string,
  listedOn: string | null,
  change: Partial<Proposal> = {},
): Proposal {
  const made = {
    ...example,
    key: name,
    model: { ...example.model, name, listedOn },
    coveredOffers: [],
    ...change,
  };
  return { ...made, list: listOf(made, TODAY) };
}

it("chooses only new models that nobody corrected and gives one reason to each young one it skips", () => {
  const [first, second] = example.slots;
  const covered = [{ colour: "czarny", size: "41" }];
  const sameOnAllegro = {
    ...second,
    category: {
      ...second.category,
      allegroCategoryId: first.category.allegroCategoryId,
    },
  };
  const corrected = { ...proposal("edited", TODAY), edited: true };

  const result = chooseProposals(
    [
      proposal("today", TODAY),
      proposal("edge", "2026-11-18"),
      proposal("too old", "2026-11-17"),
      proposal("too old and partial", "2026-11-17", { coveredOffers: covered }),
      proposal("no date", null),
      proposal("edited", TODAY, { coveredOffers: covered }),
      proposal("partial", "2026-11-18", { coveredOffers: covered, slots: [] }),
      proposal("no shoes", TODAY, { slots: [first] }),
      proposal("same category", TODAY, { slots: [first, sameOnAllegro] }),
      proposal("active", TODAY),
    ],
    {
      today: TODAY,
      edited: editedKeys([
        corrected,
        {
          ...corrected,
          key: "today",
          parts: corrected.parts.map((part) => ({ ...part, published: true })),
        },
      ]),
      active: new Set(["active"]),
    },
  );
  expect(result.chosen.map(({ key }) => key)).toEqual(["today", "edge"]);
  expect(result.skipped).toEqual({
    edited: 1,
    partial: 1,
    categories: 2,
    active: 1,
  });
  expect(result.skippedModels.map(({ name }) => name)).toEqual([
    "edited",
    "partial",
    "no shoes",
    "same category",
    "active",
  ]);
});
