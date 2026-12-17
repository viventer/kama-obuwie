import { describe, expect, it } from "vitest";
import { cardFixtures } from "@/modules/drafts/fixtures";
import {
  findIdentityProblems,
  findImportProblems,
  findJoinProblems,
} from "@/modules/drafts/importRules";
import { type ExistingModel, modelKey } from "@/modules/drafts/modelKey";
import { publicationState } from "@/modules/drafts/publicationState";
import {
  type DraftColor,
  type ImportCard,
  type ProductDraftWithId,
  type StageChange,
  StageDataSchemas,
} from "@/modules/drafts/schemas";
import {
  draftPrices,
  findPublishBlockers,
  findStageProblems,
  isFieldDisabled,
  nextStage,
  type StageContext,
  stageContextOf,
  stageStatus,
} from "@/modules/drafts/stages";
import {
  changeStage,
  hasSameColors,
  joinColors,
  markStage,
  stageDataOf,
} from "@/modules/drafts/transitions";

function fixture(screen: string, state: string) {
  const found = cardFixtures.find(
    (item) => item.screen === screen && item.state === state,
  );
  if (!found) throw new Error(`no fixture ${screen}, ${state}`);
  const { data, stage } = found;
  const context = stageContextOf(data.draft, {
    photos: data.photos,
    sizingTables: data.lists.sizingTables,
    parameters: data.parameters,
  });
  return { draft: data.draft, context, stage, data };
}
const ready = fixture("Wystawienie", "Gotowe");
const ALL = ["photos", "basics", "parameters", "titles", "description"];

const problems = (
  { draft, context }: { draft: ProductDraftWithId; context: StageContext },
  stage: Parameters<typeof findStageProblems>[1],
) =>
  findStageProblems(draft, stage, context).map(
    ({ field, message }) => `${field} | ${message}`,
  );

const colors = (change: (color: DraftColor, index: number) => object) => ({
  ...ready,
  draft: {
    ...ready.draft,
    colors: ready.draft.colors.map((color, index) => ({
      ...color,
      ...change(color, index),
    })),
  },
});
const basics = (change: object) => ({
  ...ready,
  draft: { ...ready.draft, basics: { ...ready.draft.basics, ...change } },
});
const settings = (change: object) => ({
  ...ready,
  draft: {
    ...ready.draft,
    offerSettings: { ...ready.draft.offerSettings, ...change },
  },
});

describe("findStageProblems", () => {
  it.each([
    ["ready", ready, []],
    [
      "in the cutout",
      fixture("Zdjęcia", "W obróbce"),
      ["photos:c-black | czarny: 2 zdjęcia w obróbce"],
    ],
    [
      "a failed cutout",
      fixture("Zdjęcia", "Błąd obróbki"),
      ["photos:c-black | czarny: 1 zdjęcie z błędem obróbki"],
    ],
    [
      "a color without photos",
      colors((_, index) => (index === 1 ? { photoIds: [] } : {})),
      ["photos:c-black | czarny: brak zdjęć"],
    ],
    [
      "a photo without its document",
      colors((_, index) => (index === 1 ? { photoIds: ["gone"] } : {})),
      ["photos:c-black | czarny: 1 zdjęcie bez pliku"],
    ],
    [
      "a new color with too few photos for the inherited description",
      fixture("Zdjęcia", "Brak zdjęcia używanego w opisie"),
      [
        "photos:c-green | zielony: opis modelu wymaga zdjęcia nr 4",
        "photos:c-green | zielony: opis modelu wymaga zdjęcia nr 5",
      ],
    ],
  ])("photos: %s", (_name, input, expected) => {
    expect(problems(input, "photos")).toEqual(expected);
  });

  it.each([
    ["zeros are numbers", fixture("Dane podstawowe", "Same zera"), []],
    [
      "an empty number",
      fixture("Dane podstawowe", "Brak liczby"),
      ["stock:shared:41 | liczba par, rozmiar 41"],
    ],
    [
      "its own stock of a color",
      fixture("Dane podstawowe", "Rozdzielona"),
      ["stock:c-beige:41 | kremowy: liczba par, rozmiar 41"],
    ],
    [
      "no table",
      fixture("Dane podstawowe", "Brak tabeli"),
      ["sizingTableId | tabela rozmiarów"],
    ],
    [
      "a deleted table",
      basics({ sizingTableId: "gone" }),
      ["sizingTableId | tabela rozmiarów (wybranej już nie ma)"],
    ],
    [
      "no prices",
      basics({ purchasePrice: null, suggestedPrice: null }),
      [
        "purchasePrice | cena zakupu",
        "suggestedPrice | cena w sklepie stacjonarnym",
      ],
    ],
    [
      "a POS price not above the purchase price",
      basics({ purchasePrice: 149 }),
      ["suggestedPrice | cena w sklepie stacjonarnym większa niż cena zakupu"],
    ],
    [
      "a POS price below the lowest one",
      basics({ purchasePrice: 0, suggestedPrice: 0.5 }),
      ["suggestedPrice | cena w sklepie stacjonarnym co najmniej 1 zł"],
    ],
  ] as Array<[string, typeof ready, string[]]>)(
    "basics: %s",
    (_name, input, expected) => {
      const { draft } = input;
      const context = {
        ...input.context,
        ...(draft.basics.sizingTableId === "gone" ? { sizingTable: null } : {}),
      };
      expect(problems({ draft, context }, "basics")).toEqual(expected);
    },
  );

  it("basics: needs the code, not the brand, and asks once about another model with this key", () => {
    const key = modelKey("", "TR-90") ?? "";
    const draft = { ...ready.draft, brand: "", manufacturerCode: "TR-90" };
    const other = existingModel("draft", "biały");
    const cases: Array<
      [
        string,
        Partial<ProductDraftWithId>,
        ExistingModel[] | undefined,
        string[],
      ]
    > = [
      ["no brand", { modelKey: key }, undefined, []],
      [
        "no code",
        { manufacturerCode: " - ", modelKey: "" },
        undefined,
        ["manufacturerCode"],
      ],
      ["nobody checked", { modelKey: key }, undefined, []],
      ["another model", { modelKey: key }, [other], ["existingModel"]],
      [
        "a separate model on purpose",
        { modelKey: key, separateModelKey: key },
        [other],
        [],
      ],
      [
        "the code changed after that",
        { modelKey: key, separateModelKey: modelKey("", "TR-89") ?? "" },
        [other],
        ["existingModel"],
      ],
      [
        "its own color put aside and an old product",
        { modelKey: key },
        [
          existingModel("draft", "czarny", draft.id),
          existingModel("draft", "czarny", "waits", draft.id),
          existingModel("legacy", "czarny"),
        ],
        [],
      ],
      [
        "a new color of a model",
        { modelKey: key, addsColorTo: "p" },
        [other],
        [],
      ],
    ];
    expect(
      cases.map(([name, change, existingModels]) => [
        name,
        findStageProblems({ ...draft, ...change }, "basics", {
          ...ready.context,
          existingModels,
        }).map(({ field }) => field),
      ]),
    ).toEqual(cases.map(([name, , , fields]) => [name, fields]));
  });

  it.each([
    ["ready", ready, []],
    [
      "nothing chosen",
      fixture("Parametry", "Brak"),
      ["categoryId | kategoria"],
    ],
    [
      "a required parameter",
      fixture("Wystawienie", "Braki"),
      ["parameter:Wysokość obcasa/platformy | Wysokość obcasa/platformy"],
    ],
    [
      "no producer",
      fixture("Parametry", "Brak producenta"),
      ["responsibleProducer | producent odpowiedzialny"],
    ],
    [
      "Allegro is silent",
      fixture("Parametry", "Allegro nie odpowiada"),
      ["categoryId | lista parametrów z Allegro"],
    ],
    ["inherited from the model", fixture("Parametry", "Nowy kolor modelu"), []],
  ])("parameters: %s", (_name, input, expected) => {
    expect(problems(input, "parameters")).toEqual(expected);
  });

  it.each([
    ["ready", ready, []],
    [
      "empty",
      colors((_, index) => (index === 0 ? { title: " " } : {})),
      ["title:c-white | biały-srebrny: brak tytułu"],
    ],
    [
      "two words",
      colors((_, index) => (index === 0 ? { title: "Sneakersy damskie" } : {})),
      ["title:c-white | biały-srebrny: tytuł za krótki"],
    ],
    // 69 characters fit: the longest size of that table has 5.
    [
      "too long for the longest size",
      colors((_, index) =>
        index === 0 ? { title: "Klapki damskie ".padEnd(70, "x y") } : {},
      ),
      ["title:c-white | biały-srebrny: tytuł za długi o 1"],
    ],
    [
      "its own Merchant Center title",
      colors((_, index) => (index === 0 ? { merchantTitle: "" } : {})),
      ["merchantTitle:c-white | biały-srebrny: brak tytułu Merchant Center"],
    ],
  ])("titles: %s", (name, input, expected) => {
    const context = name.startsWith("too long")
      ? fixture("Tytuł", "Długie nazwy rozmiarów").context
      : input.context;
    expect(problems({ ...input, context }, "titles")).toEqual(expected);
  });

  it("titles: Merchant Center does not matter when it is off", () => {
    const input = colors(() => ({ merchantTitle: "" }));
    input.draft.offerSettings = {
      ...input.draft.offerSettings,
      addToMerchantCenter: false,
    };
    expect(problems(input, "titles")).toEqual([]);
  });

  it.each([
    ["ready", ready, []],
    [
      "new",
      fixture("Opis", "Brak"),
      [
        "section:s-2 | Sekcja 1: dopisz parametry",
        "section:s-2 | Sekcja 1: zdjęcie",
        "section:s-3 | Sekcja 2: tekst",
        "section:s-3 | Sekcja 2: zdjęcie",
        "section:s-4 | Sekcja 3: tekst",
        "section:s-4 | Sekcja 3: zdjęcie",
      ],
    ],
    [
      "a photo number one color does not have",
      colors((_, index) =>
        index === 1
          ? { photoIds: ["c-black-1", "c-black-2", "c-black-3", "c-black-4"] }
          : {},
      ),
      ["section:s-3 | Sekcja 2: brak zdjęcia nr 5 (czarny)"],
    ],
    ["inherited from the model", fixture("Opis", "Nowy kolor modelu"), []],
  ])("description: %s", (_name, input, expected) => {
    expect(problems(input, "description")).toEqual(expected);
  });

  it("description: a waiting AI proposal asks to accept it, and is still missing text", () => {
    const input = fixture("Opis", "Brak");
    const context = {
      ...input.context,
      // s-2 has only the start rows, s-3 is empty, s-4 has no proposal.
      proposedSections: new Set(["s-2", "s-3"]),
    };
    expect(problems({ ...input, context }, "description")).toEqual([
      "accept:s-2 | Sekcja 1: zaakceptuj propozycję",
      "section:s-2 | Sekcja 1: zdjęcie",
      "accept:s-3 | Sekcja 2: zaakceptuj propozycję",
      "section:s-3 | Sekcja 2: zdjęcie",
      "section:s-4 | Sekcja 3: tekst",
      "section:s-4 | Sekcja 3: zdjęcie",
    ]);
    expect(findStageProblems(input.draft, "description", context)).toHaveLength(
      problems(input, "description").length,
    );
  });

  it("description: a proposal next to a written text changes nothing", () => {
    const context = { ...ready.context, proposedSections: new Set(["s-2"]) };
    expect(problems({ ...ready, context }, "description")).toEqual([]);
  });

  it.each([
    ["ready", ready, []],
    [
      "a cleared shop price",
      settings({ prices: { AL1: "159.00", DTC: null } }),
      ["price:DTC | cena: sklep"],
    ],
    [
      "below the lowest price of Allegro",
      settings({ prices: { AL1: "0.99", DTC: "149.00" } }),
      ["price:AL1 | cena: Allegro, co najmniej 1 zł"],
    ],
    [
      "below it in the other channels",
      settings({ prices: { AL1: "159.00", DTC: "0.50" } }),
      ["price:DTC | cena: sklep, co najmniej 1 zł"],
    ],
    [
      "no terms",
      settings({
        shippingRateId: undefined,
        returnPolicyId: undefined,
        impliedWarrantyId: undefined,
      }),
      [
        "shippingRateId | dostawa",
        "returnPolicyId | warunki zwrotów",
        "impliedWarrantyId | warunki reklamacji",
      ],
    ],
    [
      "one color of zeros is fine",
      fixture("Wystawienie", "Kolor z samymi zerami"),
      [],
    ],
    [
      "only zeros",
      fixture("Wystawienie", "Model z samymi zerami"),
      ["publish | co najmniej jeden rozmiar ze stanem większym niż 0"],
    ],
    [
      "no table on Allegro",
      fixture("Wystawienie", "Tabela bez odpowiednika"),
      ["sizingTableId | tabela rozmiarów nie istnieje na Allegro"],
    ],
    [
      "waits for its model",
      fixture("Wystawienie", "Kolor czeka na model"),
      ["publish | kolor czeka na wystawienie modelu"],
    ],
    [
      "two colors with one name",
      colors((_, index) =>
        index === 0
          ? { color: "biały", shade: "kremowy", additionalColor: undefined }
          : {},
      ),
      ["publish | różne nazwy kolorów (dwa razy kremowy)"],
    ],
  ])("publish: %s", (_name, input, expected) => {
    expect(problems(input, "publish")).toEqual(expected);
  });
});

describe("findPublishBlockers", () => {
  it("is empty only when every stage is done and nothing is missing", () => {
    expect(findPublishBlockers(ready.draft, ready.context)).toEqual([]);
    const open = markStage(ready.draft, "titles", false);
    expect(
      findPublishBlockers(open, ready.context).map(({ stage }) => stage),
    ).toEqual(["titles"]);
  });

  it("does not believe a saved Gotowe whose photo failed since", () => {
    const { photos } = fixture("Zdjęcia", "Błąd obróbki").context;
    const context = { ...ready.context, photos };
    expect(
      findPublishBlockers(ready.draft, context).map(({ field }) => field),
    ).toEqual(["photos:c-black"]);
  });
});

describe("changeStage", () => {
  const parameters = stageDataOf(ready.draft, "parameters");
  const change = (material: string): StageChange => ({
    stage: "parameters",
    data: {
      ...parameters,
      parameters: {
        ...parameters.parameters,
        required: {
          ...parameters.parameters.required,
          "Materiał zewnętrzny": material,
        },
      },
    },
  });
  const titles = (title: string): StageChange => ({
    stage: "titles",
    data: {
      ...stageDataOf(ready.draft, "titles"),
      colors: ready.draft.colors.map(({ id }) => ({ id, title })),
    },
  });
  const silent = { ...ready.context, requiredParameters: null };

  it.each([
    [
      "another correct value keeps everything",
      titles("Buty damskie czarne nowe"),
      ready.context,
      ALL,
    ],
    [
      "a removed required value takes back its stage",
      titles(""),
      ready.context,
      ["photos", "basics", "parameters", "description"],
    ],
    [
      "a changed parameter takes back the description",
      change("tkanina"),
      ready.context,
      ["photos", "basics", "parameters", "titles"],
    ],
    [
      "a removed one takes back both",
      change(""),
      ready.context,
      ["photos", "basics", "titles"],
    ],
    [
      "a silent Allegro takes back nothing",
      titles("Buty damskie czarne nowe"),
      silent,
      ALL,
    ],
  ])("%s", (_name, input, context, done) => {
    expect(changeStage(ready.draft, input, () => context).doneStages).toEqual(
      done,
    );
  });

  it("remembers the parameters from the first text on, and again at Gotowe", () => {
    const { draft, context } = fixture("Opis", "Brak");
    expect(draft.descriptionBasis).toBeUndefined();
    const written = changeStage(
      draft,
      { stage: "description", data: { description: ready.draft.description } },
      () => context,
    );
    expect(written.descriptionBasis).toEqual({
      ...draft.parameters,
      confirmed: false,
    });

    const changed = changeStage(written, change("tkanina"), () => context);
    expect(stageStatus(changed, "description")).toBe("check");
    const checked = markStage(changed, "description", true);
    expect(stageStatus(checked, "description")).toBe("done");
    expect(checked.descriptionBasis?.confirmed).toBe(true);
  });

  it("looks for what is missing in the table the change has chosen", () => {
    const { data } = ready;
    const table = data.lists.sizingTables.find(({ id }) =>
      id.includes("double"),
    );
    const next = changeStage(
      ready.draft,
      {
        stage: "basics",
        data: {
          ...stageDataOf(ready.draft, "basics"),
          basics: { ...ready.draft.basics, sizingTableId: table?.id },
        },
      },
      (draft) =>
        stageContextOf(draft, {
          photos: data.photos,
          sizingTables: data.lists.sizingTables,
          parameters: data.parameters,
        }),
    );
    // No pairs for the sizes of that table yet.
    expect(next.doneStages).not.toContain("basics");
  });

  it("clears an optional field and leaves other stages alone", () => {
    const own = changeStage(
      ready.draft,
      {
        stage: "titles",
        data: {
          addToMerchantCenter: true,
          colors: ready.draft.colors.map(({ id, title }) => ({
            id,
            title,
            merchantTitle: "Lavora",
          })),
        },
      },
      () => ready.context,
    );
    const back = changeStage(
      own,
      titles("Buty damskie nowe"),
      () => ready.context,
    );
    expect(own.colors[0]?.merchantTitle).toBe("Lavora");
    expect(back.colors[0]?.merchantTitle).toBeUndefined();
    expect(back.colors[0]?.photoIds).toEqual(ready.draft.colors[0]?.photoIds);
  });

  it("saves titles as the limits count them, and a description only with one size guide", () => {
    const colors = [{ id: "c", title: " Buty ", merchantTitle: "Buty " }];
    expect(
      StageDataSchemas.titles.parse({ colors, addToMerchantCenter: true })
        .colors,
    ).toEqual([{ id: "c", title: "Buty", merchantTitle: "Buty" }]);

    const { description } = ready.draft;
    const guides = description.filter(({ kind }) => kind === "size");
    const isSaved = (sections: typeof description) =>
      StageDataSchemas.description.safeParse({ description: sections }).success;
    expect([
      isSaved(description),
      isSaved(description.slice(0, -1)),
      isSaved([...description, ...guides]),
    ]).toEqual([true, false, false]);
  });

  it("recognises a change made for other colors", () => {
    const input = titles("Buty damskie nowe");
    const [, ...rest] = ready.draft.colors;
    expect(hasSameColors(ready.draft, input)).toBe(true);
    expect(hasSameColors({ ...ready.draft, colors: rest }, input)).toBe(false);
  });
});

describe("joinColors", () => {
  const photoIds = ["n-1", "n-2", "n-3", "n-4", "n-5"];
  const context = {
    ...ready.context,
    photos: {
      ...ready.context.photos,
      ...Object.fromEntries(
        photoIds.map((id) => [id, { state: "ready" as const }]),
      ),
    },
  };
  const added = { id: "c-new", color: "zielony", photoIds, title: "" };

  it("takes back Zdjęcia, Dane podstawowe and Tytuł for a new color", () => {
    const next = joinColors(ready.draft, [added], context);
    expect(next.colors.at(-1)?.id).toBe("c-new");
    expect(next.doneStages).toEqual(["parameters", "description"]);
    expect(stageStatus(next, "basics")).toBe("check");
    expect(stageStatus(markStage(next, "basics", true), "basics")).toBe("done");
  });

  it("takes back Opis too when the new color lacks a photo number", () => {
    const short = { ...added, photoIds: ["n-1"] };
    expect(joinColors(ready.draft, [short], context).doneStages).toEqual([
      "parameters",
    ]);
  });

  it("adds photos of a color that is already there and takes back only Zdjęcia", () => {
    const same = { ...added, color: "czarny" };
    const next = joinColors(ready.draft, [same], context);
    expect(next.colors).toHaveLength(3);
    expect(next.colors[1]?.photoIds).toHaveLength(10);
    expect(next.doneStages).toEqual(ALL.slice(1));
  });
});

it("draftPrices: the POS price is the one of Dane podstawowe", () => {
  const { draft } = fixture("Wystawienie", "Braki");
  expect(draftPrices(draft)).toEqual({ AL1: null, DTC: "149.00", POS: "149" });
});

it("nextStage goes to the next open stage, also before this one, then to the publication", () => {
  const open = markStage(ready.draft, "basics", false);
  expect([
    nextStage(open, "photos"),
    nextStage(open, "titles"),
    nextStage(open, "basics"),
  ]).toEqual(["basics", "basics", "publish"]);
});

describe("isFieldDisabled", () => {
  it.each([
    ["an ordinary stage", false, null, [false, false, false]],
    ["one wrong title", false, "title:c", [false, false, true]],
    ["every field", false, "all", [false, false, false]],
    ["locked by somebody else", true, "all", [true, true, true]],
    ["locked, with one wrong title", true, "title:c", [true, true, true]],
  ] as const)("%s", (_name, disabled, only, expected) => {
    expect(
      (["title:c", "merchantTitle:c", "title:d"] as const).map((field) =>
        isFieldDisabled({ disabled, only }, field),
      ),
    ).toEqual(expected);
  });

  it("opens the parameters with the category and the sections with the description, not the other way round", () => {
    const isOpen = (
      only: Parameters<typeof isFieldDisabled>[0]["only"],
      field: Parameters<typeof isFieldDisabled>[1],
    ) => !isFieldDisabled({ disabled: false, only }, field);
    expect([
      isOpen("categoryId", "parameter:Materiał"),
      isOpen("description", "section:s"),
      isOpen("parameter:Materiał", "categoryId"),
      isOpen("section:s", "description"),
    ]).toEqual([true, true, false, false]);
  });
});

describe("publicationState", () => {
  it.each([
    ["W toku", "publishing"],
    ["Częściowa porażka", "published"],
    ["Oznaczona jako załatwiona", "published"],
    ["Nie wiadomo, czy oferta powstała", "uncertain"],
    ["Nic się nie udało", null],
  ])("%s", (state, expected) => {
    const { publication } = fixture("Wynik", state).data;
    expect(publicationState(publication)).toBe(expected);
  });

  it("stays uncertain after the action was resolved, and Merchant Center does not count", () => {
    const { publication } = fixture(
      "Wynik",
      "Nie wiadomo, czy oferta powstała",
    ).data;
    if (!publication) throw new Error("no publication");
    const resolved = { ...publication, action: null };
    expect(publicationState(resolved)).toBe("uncertain");
    const items = resolved.items.map((item) => ({
      ...item,
      key: `${item.key}:gmc`,
    }));
    expect(publicationState({ ...resolved, items })).toBeNull();
  });
});

/** A model with the brand and the code of the tables below. */
const existingModel = (
  kind: ExistingModel["kind"],
  color: string,
  id = "e",
  modelId = id,
): ExistingModel => ({
  kind,
  id,
  modelId,
  brand: "Torven",
  manufacturerCode: "tr 90",
  colors: [{ color }],
  imageUrl: null,
});

describe("findIdentityProblems", () => {
  const draft: ProductDraftWithId = {
    ...ready.draft,
    id: "d",
    brand: "Torven",
    manufacturerCode: "TR-90",
    modelKey: "torven|tr90",
  };
  const change = { colors: [{ id: "c", color: "czarny" }] };
  const added = { ...draft, addsColorTo: "p" };

  it.each([
    ["only a color", draft, change, [existingModel("draft", "biały", "d")], []],
    [
      "a published color",
      draft,
      change,
      [existingModel("product", "czarny")],
      ["color"],
    ],
    [
      "a color that was put aside from this draft",
      draft,
      change,
      [existingModel("draft", "czarny", "waits", "d")],
      ["color"],
    ],
    [
      "two colors with one name",
      draft,
      {
        colors: [
          { id: "c", color: "beżowy", shade: "kremowy" },
          { id: "d", color: "biały", shade: "kremowy" },
        ],
      },
      [],
      ["color", "color"],
    ],
    [
      "another color of a draft with a new color",
      added,
      change,
      [
        existingModel("product", "biały", "p"),
        existingModel("draft", "zielony", "d", "p"),
      ],
      [],
    ],
  ])("%s", (_name, current, input, existing, fields) => {
    expect(
      findIdentityProblems(current, input, existing).map(({ field }) => field),
    ).toEqual(fields);
  });
});

describe("findImportProblems", () => {
  const card: ImportCard = {
    id: "k",
    groups: [{ id: "g", color: "czarny", photoIds: ["p"] }],
  };
  const photos = { p: { state: "ready" as const } };

  it.each([
    ["complete", card, photos, []],
    [
      "no color",
      { ...card, groups: [{ id: "g", color: "", photoIds: ["p"] }] },
      photos,
      ["color"],
    ],
    [
      "still uploading",
      card,
      { p: { state: "uploading" as const } },
      ["photos"],
    ],
    ["no groups", { ...card, groups: [] }, photos, ["photos"]],
    [
      "two colors with one name",
      {
        ...card,
        groups: [
          { id: "g", color: "beżowy", shade: "kremowy", photoIds: ["p"] },
          { id: "h", color: "biały", shade: "kremowy", photoIds: ["p"] },
        ],
      },
      photos,
      ["color", "color"],
    ],
  ])("%s", (_name, input, states, fields) => {
    expect(
      findImportProblems(input, { photos: states }).map(({ field }) => field),
    ).toEqual(fields);
  });
});

describe("findJoinProblems", () => {
  it("joins only another open model, with colors it can take", () => {
    const black = {
      ...ready.draft.colors[0],
      id: "c",
      color: "czarny",
      shade: undefined,
      additionalColor: undefined,
    };
    const draft: ProductDraftWithId = {
      ...ready.draft,
      id: "d",
      colors: [black],
    };
    const itself = existingModel("draft", "czarny", "d");
    const cases: Array<
      [string, ProductDraftWithId, ExistingModel, ExistingModel[], number]
    > = [
      ["a new color of a draft", draft, existingModel("draft", "biały"), [], 0],
      [
        "the same color in the draft gets the photos",
        draft,
        existingModel("draft", "czarny"),
        [],
        0,
      ],
      [
        "a new color of a published model",
        draft,
        existingModel("product", "biały"),
        [],
        0,
      ],
      [
        "the same color is published",
        draft,
        existingModel("product", "czarny"),
        [],
        1,
      ],
      [
        "a published color in a draft that adds to the product",
        draft,
        existingModel("draft", "biały", "e", "p"),
        [existingModel("product", "czarny", "p")],
        1,
      ],
      [
        "a color that waits in another draft of the product",
        draft,
        existingModel("product", "biały"),
        [existingModel("draft", "czarny", "waits", "e")],
        1,
      ],
      [
        "two colors with one name",
        { ...draft, colors: [{ ...black, color: "beżowy", shade: "kremowy" }] },
        {
          ...existingModel("draft", "biały"),
          colors: [{ color: "biały", shade: "kremowy" }],
        },
        [],
        1,
      ],
      ["an old product", draft, existingModel("legacy", "biały"), [], 1],
      ["the draft itself", draft, itself, [], 1],
      [
        "its own color put aside",
        draft,
        existingModel("draft", "biały", "waits", "d"),
        [],
        1,
      ],
      [
        "a new color of a model",
        { ...draft, addsColorTo: "p" },
        existingModel("draft", "biały"),
        [],
        1,
      ],
    ];
    expect(
      cases.map(([name, current, target, others]) => [
        name,
        findJoinProblems(current, target, [itself, target, ...others]).length,
      ]),
    ).toEqual(cases.map(([name, , , , count]) => [name, count]));
  });
});
