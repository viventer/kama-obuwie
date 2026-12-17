import { expect, it } from "vitest";
import type { AllegroBundle } from "@/integrations/allegro/flexible-bundles";
import {
  classifyModel,
  displayedBundles,
} from "@/modules/bundles/rules/classify";
import type { ShopModel } from "@/modules/bundles/rules/models";
import { pickSlots, slotOffers } from "@/modules/bundles/rules/pick";
import { makeProposals } from "@/modules/bundles/rules/proposals";
import { brokenBundles } from "@/modules/bundles/rules/relations";
import type { BundleCategory, Candidate } from "@/modules/bundles/schemas";
import type { Season } from "@/modules/catalog/schemas";

const category = (
  id: string,
  seasons: Season[] = ["zima"],
  more: Partial<BundleCategory> = {},
): BundleCategory => ({
  id,
  name: id,
  rootCategory: "obuwie męskie",
  allegroCategoryId: id,
  seasons,
  ...more,
});

/** `sizes`: "41 42" for every colour. The offer id is "<key>-<colour>-<size>". */
function model(
  key: string,
  itsCategory: BundleCategory,
  sizes: string,
  { colours = 1, pairs = 3 }: { colours?: number; pairs?: number } = {},
): ShopModel & { category: BundleCategory } {
  const list = sizes.split(" ");
  return {
    key,
    name: key,
    category: itsCategory,
    imageUrl: null,
    sizes: list,
    listedOn: "2026-12-01",
    colours: Array.from({ length: colours }, (_, colour) => ({
      name: `c${colour}`,
      offers: list.map((size) => ({
        offerId: `${key}-${colour}-${size}`,
        size,
        pairs,
        categoryId: itsCategory.allegroCategoryId,
        duplicateIds: [],
      })),
    })),
  };
}

const candidate = (
  shoe: ReturnType<typeof model>,
  bundleCount = 0,
): Candidate => ({
  ...shoe,
  colours: shoe.colours.map(({ name, offers }) => ({
    name,
    offers: offers.map(({ offerId, size, pairs }) => ({
      offerId,
      size,
      pairs,
    })),
  })),
  bundleCount,
});

/** The first slot is displayed in the offers of `entry`. A "-" before an offer: sold out. */
function bundle(
  createdBy: AllegroBundle["createdBy"],
  slots: string[][],
  entry: string[] = slots[0],
): AllegroBundle {
  return {
    id: `${createdBy}-${slots.join("/")}`,
    createdBy,
    createdAt: "2026-12-01T10:00:00Z",
    discount: null,
    slots: slots.map((offers, order) => ({
      id: `slot-${order}`,
      order,
      entryPoint: order === 0,
      requiredQuantity: 1,
      offers: offers.map((offer) => {
        const id = offer.replace(/^-/, "");
        return {
          id,
          excludedFromDiscount: false,
          entryPoint: entry.includes(id),
          available: !offer.startsWith("-"),
        };
      }),
    })),
  };
}

it("gives a proposal to a model unless our bundle is displayed in it", () => {
  const shoe = model("m", category("trzewiki"), "41 42");
  shoe.colours[0].offers[1].duplicateIds = ["second-42"];
  const [a, b] = ["m-0-41", "m-0-42"];
  const insoles = ["insoles"];
  const automaticId = (slots: string[][]) => bundle("ALLEGRO", slots).id;

  // Sizes that need a bundle, sizes that have ours, automatic bundles to delete. Null: no proposal.
  const cases: [string, AllegroBundle[], unknown][] = [
    ["in no bundle", [], [["41", "42"], [], []]],
    [
      "in our bundle that is not displayed in it",
      [bundle("USER", [insoles, [a, b]])],
      [["41", "42"], [], []],
    ],
    [
      "our bundle with accessories, even a sold out one",
      [bundle("USER", [[a, b], ["-insoles"]])],
      null,
    ],
    [
      "our bundle in one size",
      [bundle("USER", [[a, b], insoles], [a])],
      [["42"], ["41"], []],
    ],
    [
      "our bundle in the second offer of a size",
      [bundle("USER", [["second-42"], insoles])],
      [["41"], ["42"], []],
    ],
    [
      "an automatic bundle",
      [bundle("ALLEGRO", [[a, b], insoles])],
      [["41", "42"], [], [automaticId([[a, b], insoles])]],
    ],
    [
      "an automatic bundle only in the second offer of a size",
      [bundle("ALLEGRO", [["second-42"], insoles])],
      [["41", "42"], [], []],
    ],
  ];
  for (const [name, bundles, expected] of cases) {
    const needs = classifyModel(shoe, displayedBundles(bundles));
    expect(
      needs && [
        needs.model.colours.flatMap((c) => c.offers.map((o) => o.size)),
        needs.coveredOffers.map((o) => o.size),
        [...needs.automatic.keys()],
      ],
      name,
    ).toEqual(expected);
  }
});

it("picks shoes of other categories of the season, in turns, by the sizes of the new model", () => {
  const own = category("półbuty");
  const sizes = new Set(["41", "42", "43", "44", "45"]);
  const all = "41 42 43 44 45";
  const picked = (candidates: Candidate[]) =>
    pickSlots({
      category: own,
      sizes,
      season: "zima",
      candidates,
      uses: new Map(),
    }).map((slot) => slot.modelKeys);
  const boots = category("trzewiki");

  const cases: [string, Candidate[], string[][]][] = [
    [
      "not the own category, another season, another root or no common size",
      [
        candidate(model("small-sizes", category("trampki"), "25 26")),
        candidate(model("own", own, all)),
        candidate(model("summer", category("klapki", ["lato"]), all)),
        candidate(
          model(
            "women",
            category("botki", ["zima"], { rootCategory: "obuwie damskie" }),
            all,
          ),
        ),
      ],
      [],
    ],
    [
      "two categories of the panel in one Allegro category are one",
      [
        candidate(model("a", boots, all)),
        candidate(
          model(
            "b",
            category("kozaki", ["zima"], { allegroCategoryId: "trzewiki" }),
            all,
          ),
          1,
        ),
      ],
      [["a"]],
    ],
    [
      "the one in the fewest bundles, not the one with the most pairs",
      [
        candidate(model("many-pairs", boots, all, { pairs: 9 }), 2),
        candidate(model("rare", boots, all), 1),
      ],
      [["rare"]],
    ],
    [
      "only sizes of the new model count, and under five of them bring a second one",
      [
        candidate(model("wide", boots, "36 37 38 39 40 41")),
        candidate(model("narrow", boots, "41 42 43"), 5),
        candidate(model("none", boots, "36 37"), 0),
      ],
      [["narrow", "wide"]],
    ],
    [
      "at most four categories",
      ["a", "b", "c", "d", "e"].map((name) =>
        candidate(model(name, category(name), all)),
      ),
      [["a"], ["b"], ["c"], ["d"]],
    ],
  ];
  for (const [name, candidates, expected] of cases)
    expect(picked(candidates), name).toEqual(expected);
});

it("splits a big model by whole colours, keeps slots within 30 offers and shares the shoes out", () => {
  const sizes = Array.from({ length: 12 }, (_, i) => String(36 + i)).join(" ");
  const big = model("big", category("półbuty"), sizes, { colours: 3 });
  const small = model("small", category("półbuty"), sizes);
  small.listedOn = "2026-11-30";
  const [first, second] = ["a", "b"].map((name) =>
    model(name, category("trzewiki"), sizes, { colours: 3 }),
  );
  const { proposals } = makeProposals({
    models: [big, small, first, second],
    // Ours in the boots, so only the other two get a proposal.
    bundles: [first, second].map((shoe) =>
      bundle("USER", [
        shoe.colours.flatMap((c) => c.offers.map((o) => o.offerId)),
        ["x"],
      ]),
    ),
    season: "zima",
    today: "2026-12-10",
    describe: (id) => ({ name: id, modelKey: null, category: null }),
    isActive: () => true,
  });

  expect(proposals.map((p) => [p.key, p.parts.map((x) => x.colours)])).toEqual([
    ["big", [["c0", "c1"], ["c2"]]],
    ["small", [["c0"]]],
  ]);
  // Two colours of 12 sizes fit, the third would not.
  expect(proposals[0].slots[0].offerIds).toHaveLength(24);
  // "a" is in the two bundles of the split model, so the next one takes "b".
  expect(proposals.map((p) => p.slots[0].modelKeys)).toEqual([["a"], ["b"]]);

  // Each model of a slot gets its best colour before any gets a second one.
  const shared = slotOffers(
    [candidate(first), candidate(second)],
    new Set(sizes.split(" ")),
  );
  expect(shared.modelKeys).toEqual(["a", "b"]);
  expect(shared.offerIds).toHaveLength(24);
});

it("lists our bundles that nobody can buy", () => {
  const shoe = model("m", category("trzewiki"), "41 42");
  const [a, b] = ["m-0-41", "m-0-42"];
  const cases: [string, AllegroBundle, number][] = [
    [
      "a sold out slot",
      bundle("USER", [
        [a, b],
        ["-x", "-y"],
      ]),
      1,
    ],
    ["a slot with one offer left", bundle("USER", [[a], ["-x", "y"]]), 0],
    ["an automatic one", bundle("ALLEGRO", [[a], ["-x"]]), 0],
    ["not displayed in the shoe", bundle("USER", [[a], ["-x"]], []), 0],
    ["displayed in no offer of shoes", bundle("USER", [["z"], ["-x"]]), 0],
  ];
  for (const [name, broken, rows] of cases) {
    const found = brokenBundles({
      bundles: [broken],
      models: [shoe],
      describe: (id) => ({ name: id, modelKey: null, category: null }),
      offerUrl: (id) => `https://allegro.test/oferta/${id}`,
    });
    expect(found, name).toHaveLength(rows);
    if (rows)
      expect(found[0], name).toMatchObject({
        modelName: "m",
        offerCount: 2,
        soldOut: [{ category: null, products: ["x", "y"] }],
        href: `https://allegro.test/oferta/${a}`,
      });
  }
});
