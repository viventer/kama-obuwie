import { describe, expect, it } from "vitest";
import type {
  SpecificationInput,
  TextInput,
} from "@/modules/drafts/descriptionProposal";
import {
  advantagesTask,
  ownTask,
  questionsTask,
  rewriteTask,
  salesTask,
  specificationTask,
} from "@/modules/drafts/server/descriptionTasks";
import { buildTaskMessage } from "@/server/ai/task";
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
  answered: [
    { topic: "Antypoślizgowa podeszwa", answer: "tak" },
    { topic: "Rodzaj zamszu", answer: null },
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
    const { category, brand, facts, answered, images } = INPUT;
    expectPromptSnapshot(questionsTask, {
      category,
      brand,
      facts,
      answered,
      images,
    });
  });

  it("has no brand line when the brand is empty", () => {
    const { prompt } = buildTaskMessage(salesTask, { ...INPUT, brand: "" });
    expect(prompt).not.toContain("Marka:");
    expect(prompt).toContain("Kategoria: botki damskie");
  });
});
