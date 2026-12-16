import { expect, it } from "vitest";
import { orderOffers } from "@/modules/quantity-discounts/order";

it("takes one offer of every model in a round, with the colours of a model in turns", () => {
  const offers = [
    ["1", "Lavora BL-210 czarny [AB2Cr37]", 9],
    ["2", "Lavora BL-210 czarny [AB2Cr38]", 5],
    ["3", "Lavora BL-210 czarny [AB2Cr39]", 6],
    ["4", "Lavora  BL-210 beżowy [CD3Er37]", 8],
    // The old form of the same colour.
    ["5", "Lavora BL-210 beżowy AL1r38", 2],
    ["6", "Norden TX-42 brązowy [EF4Gr41]", 7],
    ["7", "Norden TX-42 brązowy [EF4Gr42]", 1],
    // Not readable: each is its own model.
    ["8", null, 3],
    ["9", "wkładki", 3],
  ].map(([id, externalId, pairs]) => ({
    id: String(id),
    externalId: externalId === null ? null : String(externalId),
    pairs: Number(pairs),
  }));

  const expected = ["1", "6", "8", "9", "4", "7", "3", "5", "2"];
  expect(orderOffers(offers)).toEqual(expected);
  expect(orderOffers([...offers].reverse())).toEqual(expected);
});
