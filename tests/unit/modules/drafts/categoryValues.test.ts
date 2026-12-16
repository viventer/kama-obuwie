import { describe, expect, it } from "vitest";
import { fitToCategory } from "@/modules/drafts/components/stages/parameters/categoryValues";

const shoes = [
  { name: "Zapięcie", required: true },
  { name: "Ocieplenie", required: false },
];
const flipFlops = [{ name: "Ocieplenie", required: true }];

describe("a change of category", () => {
  it("removes what the new one lacks and brings it back with the old one", () => {
    const filled = {
      required: { Zapięcie: "rzep" },
      optional: { Ocieplenie: "brak" },
    };

    const changed = fitToCategory(filled, flipFlops);
    expect(changed).toEqual({
      parameters: { required: { Ocieplenie: "brak" }, optional: {} },
      removed: { Zapięcie: "rzep" },
    });

    expect(fitToCategory(changed.parameters, shoes, changed.removed)).toEqual({
      parameters: filled,
      removed: {},
    });
  });
});
