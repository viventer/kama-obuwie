import { describe, expect, it } from "vitest";
import { diffLines, gapLabel } from "@/modules/ai/components/rules/lineDiff";

describe("line diff of AI rules", () => {
  it("shows removed and added lines and collapses an unchanged run", () => {
    expect(diffLines("ta sama\nlinia", "ta sama\nlinia")).toBe("same");

    const before = [
      "zostaje",
      "stara",
      "środek",
      "cisza 1",
      "cisza 2",
      "cisza 3",
      "cisza 4",
      "koniec",
    ].join("\n");
    expect(diffLines(before, before.replace("stara", "nowa"))).toEqual([
      { kind: "ctx", text: "zostaje" },
      { kind: "del", text: "stara" },
      { kind: "add", text: "nowa" },
      { kind: "ctx", text: "środek" },
      { kind: "gap", count: 5 },
    ]);
    // A trailing empty line is a removed line, not a missing comparison.
    expect(diffLines("a\n", "a")).toEqual([
      { kind: "ctx", text: "a" },
      { kind: "del", text: "" },
    ]);

    expect(gapLabel(1)).toBe("… 1 linia bez zmian");
    expect(gapLabel(2)).toBe("… 2 linie bez zmian");
    expect(gapLabel(5)).toBe("… 5 linii bez zmian");
    expect(gapLabel(12)).toBe("… 12 linii bez zmian");
    expect(gapLabel(22)).toBe("… 22 linie bez zmian");
  });
});
