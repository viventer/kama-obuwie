import { expect, it } from "vitest";
import { orderOffers } from "@/modules/quantity-discounts/order";

it("puts the models with the most sizes in stock first and models under three sizes after all rounds", () => {
  const offers = [
    // 3 sizes: in the rounds. Black has more sizes, so it starts.
    ["1", "Lavora BL-210 czarny [AB2Cr37]", 9],
    ["2", "Lavora BL-210 czarny [AB2Cr38]", 5],
    ["3", "Lavora BL-210 czarny [AB2Cr39]", 6],
    ["4", "Lavora  BL-210 beżowy [CD3Er37]", 8],
    // The old form of the same colour.
    ["5", "Lavora BL-210 beżowy AL1r38", 2],
    // 4 sizes with less stock: before Lavora. A size without stock does not count.
    ["10", "Vento K-5 szary [GH5Jr40]", 1],
    ["11", "Vento K-5 szary [GH5Jr41]", 1],
    ["12", "Vento K-5 szary [GH5Jr42]", 1],
    ["13", "Vento K-5 szary [GH5Jr43]", 1],
    ["14", "Vento K-5 szary [GH5Jr44]", 0],
    // 2 sizes: at the end, before Mira, which has fewer pairs.
    ["6", "Norden TX-42 brązowy [EF4Gr41]", 7],
    ["7", "Norden TX-42 brązowy [EF4Gr42]", 1],
    // The same size in two colours counts once: 2 sizes.
    ["15", "Mira P-1 czerwony [KL6Mr36]", 2],
    ["16", "Mira P-1 czerwony [KL6Mr37]", 2],
    ["17", "Mira P-1 biały [MN7Pr36]", 3],
    ["18", "Mira P-1 biały [MN7Pr37]", 0],
    // Not readable: each is its own model with one size.
    ["8", null, 3],
    ["9", "wkładki", 3],
  ].map(([id, externalId, pairs]) => ({
    id: String(id),
    externalId: externalId === null ? null : String(externalId),
    pairs: Number(pairs),
  }));

  const expected = [
    ...["10", "1", "11", "4", "12", "3", "13", "5", "14", "2"],
    ...["6", "15", "8", "9", "7", "17", "16", "18"],
  ];
  expect(orderOffers(offers)).toEqual(expected);
  expect(orderOffers([...offers].reverse())).toEqual(expected);
});
