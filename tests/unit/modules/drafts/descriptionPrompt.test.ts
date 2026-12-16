import { describe, it } from "vitest";
import type {
  SpecificationInput,
  TextInput,
} from "@/modules/drafts/descriptionProposal";
import {
  advantagesTask,
  ownTask,
  rewriteTask,
  salesTask,
  specificationTask,
} from "@/modules/drafts/server/descriptionTasks";
import { expectPromptSnapshot } from "../../../support/aiPrompts";

const INPUT: TextInput = {
  request: "",
  category: "botki damskie",
  brand: "Torven",
  facts: [
    {
      name: "Materiał zewnętrzny",
      value: "skóra ekologiczna",
      unit: null,
    },
    { name: "Wysokość obcasa/platformy", value: "6,5", unit: "cm" },
    { name: "Cechy", value: "ocieplane", unit: null },
  ],
  currentText: null,
  otherTexts: ["Najważniejsze zalety\n✅ Zamek – zakładasz je szybko."],
  similarTexts: ["Styl na co dzień\nLekkie botki na spacer."],
  images: ["drafts/photo-1/thumb.jpg", "drafts/photo-2/thumb.jpg"],
};

const SPECIFICATION: SpecificationInput = {
  category: INPUT.category,
  parameters: INPUT.facts.slice(0, 2),
};

describe("AI descriptions", () => {
  it("sends the saved prompt of each command in its version", () => {
    expectPromptSnapshot(salesTask, INPUT);
    expectPromptSnapshot(advantagesTask, INPUT);
    expectPromptSnapshot(ownTask, {
      ...INPUT,
      request: "Napisz o podeszwie z pianki EVA",
    });
    expectPromptSnapshot(rewriteTask, {
      ...INPUT,
      request: "Krócej",
      currentText: "Botki do biura\nStabilny słupek i wygodny zamek.",
      images: [],
    });
    expectPromptSnapshot(specificationTask, SPECIFICATION);
  });
});
