import { describe, expect, it } from "vitest";
import {
  isRulesBackGuard,
  nextRulesVersion,
  RULES_BACK_GUARD,
  shouldBlockRouterTraverse,
  shouldConfirmRulesBack,
  versionsAfter,
} from "@/modules/ai/components/rules/rulesGuard";
import { restoreDescription } from "@/modules/ai/components/rules/rulesText";

describe("AI rules back guard", () => {
  it("recognises only the sentinel entry", () => {
    expect(isRulesBackGuard(null)).toBe(false);
    expect(isRulesBackGuard({ __NA: true })).toBe(false);
    expect(isRulesBackGuard({ [RULES_BACK_GUARD]: true, __NA: true })).toBe(
      true,
    );
  });

  it("asks only when Back pops the sentinel of a dirty draft", () => {
    expect(
      shouldConfirmRulesBack({ dirty: true, leftGuard: true, skipping: false }),
    ).toBe(true);
    // The history sheet's own entry is on top: Back closes the sheet.
    expect(
      shouldConfirmRulesBack({
        dirty: true,
        leftGuard: false,
        skipping: false,
      }),
    ).toBe(false);
    // A clean draft, and the back() that removes the sentinel, stay quiet.
    expect(
      shouldConfirmRulesBack({
        dirty: false,
        leftGuard: true,
        skipping: false,
      }),
    ).toBe(false);
    expect(
      shouldConfirmRulesBack({ dirty: true, leftGuard: true, skipping: true }),
    ).toBe(false);
  });

  it("stops Next only for a same-URL pop that is ours", () => {
    expect(
      shouldBlockRouterTraverse({
        sameUrl: true,
        confirm: true,
        skipping: false,
      }),
    ).toBe(true);
    expect(
      shouldBlockRouterTraverse({
        sameUrl: true,
        confirm: false,
        skipping: true,
      }),
    ).toBe(true);
    // Closing the sheet, or leaving for real, changes the URL.
    expect(
      shouldBlockRouterTraverse({
        sameUrl: false,
        confirm: false,
        skipping: true,
      }),
    ).toBe(false);
    expect(
      shouldBlockRouterTraverse({
        sameUrl: false,
        confirm: true,
        skipping: false,
      }),
    ).toBe(false);
  });
});

describe("restore dialog version", () => {
  it("names the next version from the page, not from a missing history", () => {
    // History unloaded (sheet closed) used to fall back to 0 and say "wersję 1".
    expect(nextRulesVersion(1)).toBe(2);
    expect(versionsAfter([4, 3, 2, 0], 2)).toEqual([4, 3]);
    const text = restoreDescription({
      version: 2,
      next: nextRulesVersion(1),
      areaName: "Tytuły",
      between: versionsAfter([1], 2),
      unsaved: false,
    });
    expect(text).toContain("zapiszemy jako wersję 2");
    expect(text).not.toContain("wersję 1");
  });
});
