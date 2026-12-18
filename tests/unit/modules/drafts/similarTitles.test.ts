import { describe, expect, it } from "vitest";
import type { ProductDraft } from "@/modules/drafts/schemas";
import {
  markTitleWords,
  type RankedModel,
  rankSimilarTitles,
} from "@/modules/drafts/similarTitles";

type Draft = Pick<ProductDraft, "parameters" | "features" | "brand" | "colors">;

const DRAFT: Draft = {
  brand: "Torven",
  features: ["lekkie", "na co dzień"],
  parameters: {
    required: {
      Zapięcie: ["sznurowane"],
      "Materiał zewnętrzny": "tkanina",
      Wysokość: "niskie",
      Marka: "Torven",
    },
    optional: { Płeć: ["kobieta"], "Kolor podeszwy": "" },
  },
  colors: [
    {
      id: "c-black",
      color: "czarny",
      shade: "",
      additionalColor: "",
      title: "",
      photoIds: [],
    },
  ] as ProductDraft["colors"],
};

const model = (
  title: string,
  values: Record<string, string | string[]>,
  extra: Partial<RankedModel> = {},
): RankedModel => ({
  title,
  brand: "",
  colors: [],
  parameters: { required: values, optional: {} },
  features: [],
  ...extra,
});

describe("similar titles", () => {
  it("ranks by the same parameters, features and brand, keeps the gender and repeats no title", () => {
    const models = [
      // The newest first: a tie keeps this order.
      model("A wrong gender", {
        Płeć: "mężczyzna",
        Zapięcie: ["sznurowane"],
        "Materiał zewnętrzny": "tkanina",
        Wysokość: "niskie",
      }),
      model("B one value", { Płeć: "kobieta", Wysokość: "niskie" }),
      model("C all values", {
        Płeć: ["kobieta"],
        Zapięcie: ["Sznurowane"],
        "Materiał zewnętrzny": "tkanina",
        Wysokość: "niskie",
      }),
      model(
        "C all values",
        { Zapięcie: ["sznurowane"], Wysokość: "niskie" },
        { features: ["lekkie"] },
      ),
      model(
        "D one value, same brand",
        { Wysokość: "niskie" },
        {
          brand: " torven",
        },
      ),
      model("E nothing the same", { Wysokość: "wysokie" }),
    ];

    expect(rankSimilarTitles(DRAFT, models).map(({ title }) => title)).toEqual([
      "C all values",
      "D one value, same brand",
      "B one value",
      "E nothing the same",
    ]);
    // Only models for another gender: better them than nothing.
    expect(
      rankSimilarTitles(DRAFT, [models[0]]).map(({ title }) => title),
    ).toEqual(["A wrong gender"]);
  });

  it("marks the words of a copied title that the draft does not confirm", () => {
    const doubts = (
      title: string,
      from: Partial<RankedModel> = {},
      draft: Partial<Draft> = {},
      ofSameModel = false,
    ) =>
      markTitleWords(
        { title, brand: "", colors: [], ...from },
        { ...DRAFT, ...draft },
        { ofSameModel },
      )
        .filter(({ doubt }) => doubt)
        .map(({ text }) => text);
    const eco = {
      parameters: {
        required: { "Materiał zewnętrzny": "skóra ekologiczna" },
        optional: {},
      },
    };

    expect({
      color: doubts("BUTY DAMSKIE Białe Czarne Lekkie", {
        colors: [{ color: "biały" }, { color: "czarny" }],
      }),
      brand: doubts("BUTY DAMSKIE „Lavora” Torven", { brand: "Lavora" }),
      feature: doubts("BUTY DAMSKIE Ocieplane Polskie Nieocieplane"),
      featureOfSameModel: doubts(
        "BUTY DAMSKIE Ocieplane Polskie",
        {},
        {},
        true,
      ),
      featureInData: doubts(
        "BUTY DAMSKIE Ocieplane",
        {},
        { features: ["ocieplane"] },
      ),
      fakeLeather: doubts("BUTY DAMSKIE Skórzane Lekkie", {}, eco),
      fakeLeatherSaid: doubts("BUTY DAMSKIE Skóra Ekologiczna", {}, eco),
    }).toEqual({
      color: ["Białe"],
      brand: ["„Lavora”"],
      feature: ["Ocieplane", "Polskie"],
      featureOfSameModel: [],
      featureInData: [],
      fakeLeather: ["Skórzane"],
      fakeLeatherSaid: [],
    });
  });
});
