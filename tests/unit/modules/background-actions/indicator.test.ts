import { describe, expect, it } from "vitest";
import {
  finishedMine,
  pickPreview,
  pollInterval,
  stateLabel,
} from "@/modules/background-actions/components/indicator/logic";
import {
  countLabel,
  itemNounOf,
  pluralForm,
  resultButtonLabel,
} from "@/modules/background-actions/format";
import type {
  ActionState,
  ActionSummary,
  ItemCounts,
} from "@/server/background-actions/types";

const ME = "user-me";
const none: ItemCounts = {
  waiting: 0,
  running: 0,
  retrying: 0,
  succeeded: 0,
  warning: 0,
  data_error: 0,
  transient_error: 0,
  needs_check: 0,
  skipped: 0,
};

function action(
  id: string,
  state: ActionState,
  options: {
    author?: string;
    startedAt?: number;
    counts?: Partial<ItemCounts>;
  } = {},
): ActionSummary {
  const counts = { ...none, ...options.counts };
  return {
    id,
    type: "test",
    title: id,
    author: { id: options.author ?? ME, name: "Anna" },
    startedAt: options.startedAt ?? 1,
    progressAt: 1,
    state,
    counts,
    total: Object.values(counts).reduce((sum, n) => sum + n, 0),
  };
}

describe("end-of-action messages", () => {
  it("only my actions that were running in the previous read get one", () => {
    const before = [
      action("mine-done", "running"),
      action("mine-failed", "running"),
      action("mine-stopped", "running"),
      action("mine-running", "running"),
      action("theirs", "running", { author: "someone-else" }),
      action("old", "succeeded"),
    ];
    const after = [
      action("mine-done", "succeeded"),
      action("mine-failed", "failed"),
      action("mine-stopped", "stopped"),
      action("mine-running", "running"),
      action("theirs", "succeeded", { author: "someone-else" }),
      action("old", "succeeded"),
      action("new-and-done", "succeeded"),
    ];

    expect(finishedMine(before, after, ME).map((a) => a.id)).toEqual([
      "mine-done",
      "mine-failed",
    ]);
    // Entering the panel: nothing to compare with, so nothing finished earlier makes a message.
    expect(finishedMine(undefined, after, ME)).toEqual([]);
  });
});

describe("indicator preview", () => {
  it("lists failed and running actions of everybody, then my succeeded ones, at most 6", () => {
    const actions = [
      action("done-mine", "succeeded", { startedAt: 9 }),
      action("done-theirs", "succeeded", { author: "x", startedAt: 8 }),
      action("run-old", "running", { startedAt: 2 }),
      action("run-new", "running", { startedAt: 7 }),
      action("fail-old", "failed", { startedAt: 1 }),
      action("fail-new", "failed", { startedAt: 6 }),
      action("stopped", "stopped", { startedAt: 10 }),
    ];

    expect(pickPreview(actions, ME)).toEqual([
      "fail-new",
      "fail-old",
      "run-new",
      "run-old",
      "done-mine",
    ]);
    expect(pickPreview(actions, ME, 3)).toEqual([
      "fail-new",
      "fail-old",
      "run-new",
    ]);
  });

  it("an action with only warnings is named „Wymaga uwagi”", () => {
    const warnings = action("w", "failed", {
      counts: { succeeded: 3, warning: 1 },
    });
    const errors = action("e", "failed", {
      counts: { succeeded: 3, warning: 1, data_error: 1 },
    });

    expect(stateLabel(warnings)).toBe("Wymaga uwagi");
    expect(stateLabel(errors)).toBe("Nieudane: 2");
  });
});

describe("texts and polling", () => {
  it("the result button names the number of succeeded items in the right form", () => {
    const button = {
      verb: "Pobierz",
      noun: ["etykietę", "etykiety", "etykiet"] as [string, string, string],
      href: "/x",
    };
    expect(
      [1, 2, 4, 5, 12, 14, 22, 25].map((n) => resultButtonLabel(button, n)),
    ).toEqual([
      "Pobierz 1 etykietę",
      "Pobierz 2 etykiety",
      "Pobierz 4 etykiety",
      "Pobierz 5 etykiet",
      "Pobierz 12 etykiet",
      "Pobierz 14 etykiet",
      "Pobierz 22 etykiety",
      "Pobierz 25 etykiet",
    ]);
    expect(pluralForm(0, ["a", "b", "c"])).toBe("c");
  });

  it("an item is counted with the noun of its kind of action, „element” when the kind gives none", () => {
    const nouns = { labels: ["zamówienie", "zamówienia", "zamówień"] as const };
    expect(countLabel(3, itemNounOf(nouns, "labels"))).toBe("3 zamówienia");
    expect(countLabel(5, itemNounOf(nouns, "labels"))).toBe("5 zamówień");
    expect(countLabel(2, itemNounOf(nouns, "other"))).toBe("2 elementy");
    expect(countLabel(1, itemNounOf(undefined, "other"))).toBe("1 element");
  });

  it("the pause between reads follows spec §5.4", () => {
    const pause = (
      actionsPageOpen: boolean,
      anyRunning: boolean,
      mineRunning: boolean,
    ) => pollInterval({ actionsPageOpen, anyRunning, mineRunning });

    expect(pause(true, true, false)).toBe(5_000);
    expect(pause(true, true, true)).toBe(5_000);
    expect(pause(false, true, true)).toBe(15_000);
    expect(pause(false, true, false)).toBe(60_000);
    expect(pause(true, false, false)).toBe(60_000);
    expect(pause(false, false, false)).toBe(60_000);
  });
});
