import { expect, it } from "vitest";
import { toGrosze } from "@/lib/money";

it("converts to grosze, rounding float artifacts (19.99 * 100 = 1998.9999...)", () => {
  expect(["129.99", "100", "19.99", "0.29"].map(toGrosze)).toEqual([
    12999, 10000, 1999, 29,
  ]);
});
