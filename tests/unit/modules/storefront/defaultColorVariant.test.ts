import { expect, it } from "vitest";
import { defaultColorVariant } from "@/modules/storefront/defaultColorVariant";

const offer = (...stocks: string[]) => ({
  availability: Object.fromEntries(
    stocks.map((value, index) => [String(38 + index), { value }]),
  ),
});

it("opens the first color in stock, and the first one when all are sold out", () => {
  const colors = ["czarny", "biały", "beżowy"];
  const cases: [Parameters<typeof defaultColorVariant>[1], string][] = [
    [{ czarny: offer("0", "1"), biały: offer("2") }, "czarny"],
    [
      { czarny: offer("0", "0"), biały: offer("0"), beżowy: offer("3") },
      "beżowy",
    ],
    // A color without an offer, e.g. one that waits for its publication.
    [{ biały: offer("1") }, "biały"],
    [{ czarny: offer("0"), biały: offer("0") }, "czarny"],
    [{}, "czarny"],
  ];

  expect(cases.map(([offers]) => defaultColorVariant(colors, offers))).toEqual(
    cases.map(([, expected]) => expected),
  );
});
