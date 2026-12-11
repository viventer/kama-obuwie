import { describe, expect, it } from "vitest";
import { resolveSingleAvailabilityKey } from "@/modules/offers/availability";

describe("resolveSingleAvailabilityKey", () => {
  it("picks the only key, prefers '0', else the first, falls back to '0'", () => {
    expect({
      only: resolveSingleAvailabilityKey({ X: 1 }),
      preferZero: resolveSingleAvailabilityKey({ A: 1, "0": 2 }),
      first: resolveSingleAvailabilityKey({ A: 1, B: 2 }),
      nullish: resolveSingleAvailabilityKey(null),
      empty: resolveSingleAvailabilityKey({}),
    }).toEqual({
      only: "X",
      preferZero: "0",
      first: "A",
      nullish: "0",
      empty: "0",
    });
  });
});
