import { describe, expect, it } from "vitest";
import {
  cutoutDisplayState,
  NO_ANSWER_FAILURE,
} from "@/modules/drafts/cutoutState";
import type { DraftPhoto } from "@/modules/drafts/schemas";

describe("the shown state of a cutout", () => {
  it("comes from the document and the active items of F9 (spec §5)", () => {
    const failure = "Nie udało się znaleźć buta na zdjęciu.";
    const ai = { kind: "use" as const, format: "square" as const };
    const cases: [
      DraftPhoto["state"],
      { active?: boolean; failure?: string; ai?: typeof ai },
      ReturnType<typeof cutoutDisplayState>,
    ][] = [
      ["ready", {}, { kind: "ready" }],
      ["ready", { active: true }, { kind: "ready" }],
      ["processing", { active: true }, { kind: "processing" }],
      ["failed", { active: true, failure }, { kind: "processing" }],
      ["failed", { failure }, { kind: "failed", reason: failure }],
      ["processing", {}, { kind: "failed", reason: NO_ANSWER_FAILURE }],
      ["uploading", { active: true }, { kind: "uploading" }],
      ["ready", { ai }, { kind: "ready" }],
    ];
    for (const [state, { active, ...photo }, expected] of cases)
      expect(
        cutoutDisplayState(
          { id: "p", state, ...photo },
          active ? { p: "cutout-1" } : {},
        ),
        `${state} ${JSON.stringify({ active, ...photo })}`,
      ).toEqual(expected);
  });
});
