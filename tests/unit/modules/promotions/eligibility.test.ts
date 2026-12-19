import { expect, it } from "vitest";
import { pickProposals } from "@/modules/promotions/rules/proposals";
import { scoreColour } from "@/modules/promotions/rules/score";
import type { PromotionColour } from "@/modules/promotions/schemas";
import { colour, size, TODAY } from "./build";

type Offer = PromotionColour["sizes"][number];

/**
 * Sizes from 36 up, one character each: `x` in stock, `.` sold out (offer kept, no pairs), `H` in stock and
 * highlighted now.
 */
const run = (pattern: string): Offer[] =>
  [...pattern].map((c, i) => ({
    ...size(String(36 + i), c === "." ? 0 : 4, 1, 60, 4),
    highlighted: c === "H",
  }));

/** A proven colour; a running highlight when the pattern has an `H`. */
const shoe = (id: string, pattern: string): PromotionColour =>
  colour(id, {
    sizes: run(pattern),
    ...(pattern.includes("H")
      ? { highlight: { state: "running", endsOn: null, sales: 2 } }
      : {}),
  });

/** Labels of the sizes with no unmet condition. */
const eligible = (c: PromotionColour): string[] =>
  scoreColour(c, TODAY)
    .filter(({ score }) => score.unmet.length === 0)
    .map(({ size }) => size.size);

it("requires a continuous run appropriate for the number of available sizes", () => {
  const cases: [string, string[]][] = [
    [".xxx...", ["38"]],
    [".xx.x..", []],
    [".xxx.x.", ["37", "38", "39"]],
    [".xxxx..", ["37", "38", "39", "40"]],
    ["xx..xx", []],
    ["xx.xx.x", ["36", "37", "39", "40"]],
  ];
  for (const [pattern, expected] of cases) {
    expect(eligible(shoe("a", pattern)), pattern).toEqual(expected);
  }
});

it("counts the highlighted size towards five and keeps two intervening positions, even sold out", () => {
  const cases: [string, string[]][] = [
    ["H..xxx", []],
    ["Hx..xxx", ["40", "41", "42"]],
    ["xxHxx", []],
    ["xxx..Hx", ["36", "37", "38"]],
    ["xH..xxx", ["40", "41", "42"]],
    ["HxxxxxH", []],
  ];
  for (const [pattern, expected] of cases) {
    expect(eligible(shoe("a", pattern)), pattern).toEqual(expected);
  }
});

it("proposes only eligible sizes even when competing offers score above 45", () => {
  const candidates = [
    shoe("middle", ".xxx..."),
    shoe("gap", ".xx.x.."),
    shoe("second", "xxHxxxxx"),
    shoe("third", "HxxxxxH"),
  ];
  expect(pickProposals(candidates, TODAY).proven).toEqual([
    "middle:38",
    "second:41",
  ]);
});
