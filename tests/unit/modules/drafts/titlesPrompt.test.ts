import { describe, expect, it } from "vitest";
import { titlesTask } from "@/modules/drafts/server/titlesTask";
import { buildTaskMessage } from "@/server/ai/task";
import { expectPromptSnapshot } from "../../../support/aiPrompts";

describe("AI titles", () => {
  it("sends the saved prompt of its version", () => {
    expectPromptSnapshot(titlesTask, {
      category: "Botki damskie",
      brand: "Torven",
      mentionBrand: false,
      color: "czarny",
      mentionColor: true,
      facts: [
        { name: "Materiał zewnętrzny", value: "skóra ekologiczna" },
        { name: "Cechy", value: "ocieplane" },
      ],
      patternTitle: "BOTKI DAMSKIE Ocieplane Eleganckie Na Obcasie Białe",
      similarTitles: ["BOTKI DAMSKIE Ocieplane Eleganckie Wysokie Czarne"],
      minLength: 60,
      maxLength: 69,
      instruction: null,
      earlierInstructions: [],
      images: ["drafts/photo-1/thumb.jpg"],
    });
  });

  it("has no brand line when the brand is empty", () => {
    const input = {
      category: "Botki damskie",
      brand: " ",
      mentionBrand: true,
      color: "czarny",
      mentionColor: true,
      facts: [],
      patternTitle: null,
      similarTitles: [],
      minLength: 60,
      maxLength: 69,
      instruction: null,
      earlierInstructions: [],
      images: [],
    };
    expect(buildTaskMessage(titlesTask, input).prompt).not.toContain("Marka:");
  });
});
