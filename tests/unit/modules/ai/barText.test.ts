import { describe, expect, it } from "vitest";
import {
  acceptedText,
  budgetNote,
  limitMessage,
} from "@/modules/ai/components/barText";
import type { AiLimits } from "@/server/ai/types";

// Midnight of 1 January 2027 in Poland is 23:00 UTC on 31 December, and 1 July is 22:00 UTC on 30 June (summer time).
const limits = (company: string, remainingUsd: number | null): AiLimits => ({
  user: "OK",
  company: "OK",
  remainingUsd,
  resetsAt: { user: "2026-12-15T23:00:00.000Z", company },
});

describe("AI bar texts", () => {
  it("names the month and the amount as the spec §4 says", () => {
    const december = limits("2026-12-31T23:00:00.000Z", 9.8);
    expect(budgetNote(december)).toBe(
      "Budżet AI na grudzień: zostało 9,80 USD.",
    );
    expect(limitMessage("COMPANY", december)).toBe(
      "Miesięczny budżet AI jest wykorzystany. Odnowi się 1 stycznia, możesz wpisać treść ręcznie.",
    );
    // The month comes from Polish time, so the renewal of 1 July (22:00 UTC) is still a budget for June.
    const june = limits("2026-06-30T22:00:00.000Z", 5);
    expect(budgetNote(june)).toBe("Budżet AI na czerwiec: zostało 5,00 USD.");
    expect(limitMessage("COMPANY", june)).toContain("Odnowi się 1 lipca,");
    expect(budgetNote(limits("2026-12-31T23:00:00.000Z", null))).toBeNull();
  });

  it("prints the time of acceptance in Polish time", () => {
    const by = { id: "u-anna", name: "Anna" };
    expect(acceptedText({ by, at: "2026-12-15T13:02:00.000Z" })).toBe(
      "Zaakceptowano 14:02, Anna",
    );
    expect(acceptedText({ by, at: "2026-06-15T22:05:00.000Z" })).toBe(
      "Zaakceptowano 00:05, Anna",
    );
  });
});
