/**
 * The data of the accepted mockup (docs/new-version/features/F6-zestawy-obuwia/mockup/zestawy-a.html) in the shape of
 * the contracts. For tests and for building the pages only: nothing in the application may import it after the merge.
 */
import type {
  CategoryWithId,
  Season,
  ShoeRootCategory,
} from "@/modules/catalog/schemas";
import type {
  ActionItem,
  ActionSummary,
  ItemState,
} from "@/server/background-actions/types";
import {
  type AutomationIssue,
  type AutomationRun,
  type BrokenBundle,
  type BundleAutomationView,
  type BundleCategory,
  type BundlesView,
  type Candidate,
  type CheckSummary,
  type Proposal,
  PUBLISH_OPERATION_TYPE,
  partItemKey,
  proposalHref,
} from "./schemas";

const CHECK_ID = "6f1c2a34-5b6d-4e7f-8a9b-0c1d2e3f4a5b";
const CHECKED_AT = "2026-12-10T09:14:00+01:00";
const STARTED_AT = Date.parse("2026-12-10T09:20:00+01:00");
const ANNA = { id: "user-1", name: "Anna" };

// ---------- Categories ----------

const MEN = "obuwie męskie";
const WOMEN = "obuwie damskie";
const KIDS = "obuwie dziecięce";
const ALL_YEAR: Season[] = ["wiosna", "lato", "jesień", "zima"];
const COLD: Season[] = ["jesień", "zima"];

const categories = new Map<string, BundleCategory>();

function category(
  rootCategory: ShoeRootCategory,
  name: string,
  seasons: Season[],
): void {
  const number = String(categories.size + 1);
  categories.set(`${rootCategory}/${name}`, {
    id: `category-${number}`,
    name,
    rootCategory,
    allegroCategoryId: `2570${number.padStart(2, "0")}`,
    seasons,
  });
}

category(MEN, "Półbuty", ALL_YEAR);
category(MEN, "Trzewiki", COLD);
category(MEN, "Sneakersy", ALL_YEAR);
category(MEN, "Klapki", ["lato"]);
category(MEN, "Kapcie", COLD);
category(MEN, "Śniegowce", ["zima"]);
category(WOMEN, "Botki", COLD);
category(WOMEN, "Baleriny", ["wiosna", "lato"]);
category(WOMEN, "Espadryle", []);
category(WOMEN, "Kozaki", COLD);
category(WOMEN, "Sneakersy", ALL_YEAR);
category(WOMEN, "Kapcie", COLD);
category(WOMEN, "Śniegowce", ["zima"]);
category(KIDS, "Trzewiki", COLD);
category(KIDS, "Trampki", ALL_YEAR);
category(KIDS, "Kapcie", COLD);
category(KIDS, "Halówki", ALL_YEAR);
category(KIDS, "Śniegowce", ["zima"]);
category(KIDS, "Sandały", ["lato"]);
category(KIDS, "Klapki", ["lato"]);

function categoryOf(root: ShoeRootCategory, name: string): BundleCategory {
  const found = categories.get(`${root}/${name}`);
  if (!found) throw new Error(`No category ${root}/${name}`);
  return found;
}

/** For the page "Sezony kategorii", which reads the categories of the catalog. */
export const seasonCategories: CategoryWithId[] = [...categories.values()].map(
  ({ seasons, ...item }) => ({
    ...item,
    variantParameters: [],
    // One without a season has no field at all, like every category before F6.
    ...(seasons.length > 0 ? { seasons } : {}),
  }),
);

// ---------- Models ----------

const COLOURS = ["czarny", "granatowy", "szary", "różowy", "bordowy", "beżowy"];
let models = 0;
let offers = 0;

/** `pairs`: "size:pairs" of the whole model. They are divided between its colours, at least one pair each. */
function model(
  name: string,
  itsCategory: BundleCategory,
  pairs: string,
  colours = 1,
  bundleCount = 0,
  listedOn: string | null = "2026-09-01",
): Candidate {
  models += 1;
  const sizes = pairs.split(" ").map((text) => {
    const [size = "", count = "0"] = text.split(":");
    return { size, pairs: Number(count) };
  });
  return {
    key: `m${models.toString(16).padStart(16, "0")}`,
    name,
    category: itsCategory,
    imageUrl: null,
    sizes: sizes.map(({ size }) => size),
    colours: COLOURS.slice(0, colours).map((colour, index) => ({
      name: colour,
      offers: sizes
        .filter((size) => size.pairs > 0)
        .map((size) => {
          offers += 1;
          return {
            offerId: String(17_500_000_000 + offers),
            size: size.size,
            pairs: Math.max(
              1,
              Math.floor((size.pairs + colours - 1 - index) / colours),
            ),
          };
        }),
    })),
    listedOn,
    bundleCount,
  };
}

// biome-ignore format: one model in a line
const candidates: Candidate[] = [
  model("Norvik 812", categoryOf(MEN, "Trzewiki"), "41:8 42:12 43:14 44:11 45:9 46:4", 2, 1),
  model("Tamaro 63", categoryOf(MEN, "Trzewiki"), "41:5 42:7 43:9 44:9 45:6 46:2", 1, 2),
  model("Norvik 790", categoryOf(MEN, "Trzewiki"), "41:0 42:3 43:4 44:2 45:0 46:0"),
  model("Tamaro Runa", categoryOf(MEN, "Sneakersy"), "41:6 42:10 43:12 44:10 45:7 46:3", 3, 2),
  model("Velto 21", categoryOf(MEN, "Sneakersy"), "41:4 42:6 43:6 44:5 45:3 46:2", 1, 1),
  model("Domisia Filc", categoryOf(MEN, "Kapcie"), "41:0 42:4 43:6 44:5 45:0 46:0", 1, 1),
  model("Domisia 340", categoryOf(MEN, "Kapcie"), "41:3 42:5 43:7 44:0 45:4 46:0", 2, 3),
  model("Norvik Alp", categoryOf(MEN, "Śniegowce"), "41:3 42:6 43:8 44:7 45:5 46:2"),
  model("Velto Snow", categoryOf(MEN, "Śniegowce"), "41:2 42:2 43:4 44:3 45:2 46:2", 2, 1),
  model("Norvik 402", categoryOf(MEN, "Półbuty"), "41:5 42:8 43:9 44:9 45:6 46:3", 2, 2),
  model("Norvik Lido", categoryOf(MEN, "Klapki"), "41:2 42:3 43:5 44:4 45:4 46:2"),
  model("Lavora 2190", categoryOf(WOMEN, "Botki"), "36:6 37:9 38:14 39:12 40:8 41:3", 2, 1),
  model("Lavora 2144", categoryOf(WOMEN, "Botki"), "36:2 37:4 38:6 39:5 40:2 41:0", 1, 2),
  model("Lavora Nela", categoryOf(WOMEN, "Kozaki"), "36:4 37:7 38:9 39:8 40:5 41:2", 2),
  model("Tamaro Iga", categoryOf(WOMEN, "Kozaki"), "36:3 37:3 38:5 39:4 40:2 41:1", 1, 2),
  model("Velto Mia", categoryOf(WOMEN, "Sneakersy"), "36:7 37:11 38:15 39:13 40:9 41:4", 3, 1),
  model("Domisia 205", categoryOf(WOMEN, "Kapcie"), "36:5 37:9 38:12 39:10 40:6 41:3", 2, 2),
  model("Domisia Miś", categoryOf(WOMEN, "Kapcie"), "36:4 37:6 38:8 39:8 40:4 41:2", 2, 1),
  model("Lavora Frost", categoryOf(WOMEN, "Śniegowce"), "36:3 37:5 38:8 39:7 40:4 41:2", 1, 1),
  model("Pikolo 54", categoryOf(KIDS, "Trzewiki"), "25:4 26:5 27:6 28:6 29:5 30:3", 2, 1),
  model("Pikolo Leo", categoryOf(KIDS, "Trzewiki"), "25:2 26:3 27:4 28:4 29:2 30:1"),
  model("Domisia Kotek", categoryOf(KIDS, "Kapcie"), "25:5 26:7 27:8 28:7 29:6 30:4", 2, 2),
  model("Pikolo Dino", categoryOf(KIDS, "Kapcie"), "25:3 26:4 27:4 28:5 29:3 30:2", 1, 1),
  model("Velto Kid", categoryOf(KIDS, "Trampki"), "25:4 26:6 27:7 28:7 29:5 30:4", 3, 1),
  model("Velto Junior", categoryOf(KIDS, "Trampki"), "31:2 32:4 33:5 34:5 35:3 36:2", 2, 1),
  model("Pikolo Rap", categoryOf(KIDS, "Trampki"), "31:0 32:2 33:3 34:3 35:1 36:0"),
  model("Velto Hala", categoryOf(KIDS, "Halówki"), "25:0 26:0 27:3 28:4 29:4 30:3", 2),
  model("Pikolo Gol", categoryOf(KIDS, "Halówki"), "25:1 26:0 27:2 28:0 29:2 30:2", 1, 1),
  model("Pikolo Zima", categoryOf(KIDS, "Śniegowce"), "25:3 26:4 27:6 28:6 29:4 30:3", 2),
  model("Pikolo Lato", categoryOf(KIDS, "Sandały"), "31:3 32:4 33:4 34:5 35:3 36:1", 2, 1),
  model("Domisia Fala", categoryOf(KIDS, "Klapki"), "31:2 32:3 33:5 34:4 35:4 36:2"),
];

// ---------- Proposals ----------

const candidate = (name: string): Candidate => {
  const found = candidates.find((item) => item.name === name);
  if (!found) throw new Error(`No model ${name}`);
  return found;
};
const offerIdsOf = (item: Pick<Candidate, "colours">): string[] =>
  item.colours.flatMap((colour) => colour.offers.map((o) => o.offerId));

/** `picks`: the names of the models of each slot. */
function proposal(
  list: Proposal["list"],
  { bundleCount: _, ...newModel }: Candidate,
  picks: string[][],
  more: Partial<Proposal> = {},
): Proposal {
  return {
    key: newModel.key,
    version: 1,
    edited: false,
    list,
    model: newModel,
    coveredOffers: [],
    slots: picks.map((names) => {
      const chosen = names.map(candidate);
      return {
        category: chosen[0].category,
        modelKeys: chosen.map((item) => item.key),
        offerIds: chosen.flatMap(offerIdsOf),
      };
    }),
    automaticBundles: [],
    parts: [part(1, newModel.colours)],
    ...more,
  };
}

const part = (
  number: number,
  colours: Candidate["colours"],
): Proposal["parts"][number] => ({
  number,
  colours: colours.map((colour) => colour.name),
  offerIds: offerIdsOf({ colours }),
  sentOfferIds: null,
  sentVersion: null,
  published: false,
});

// biome-ignore format: one model in a line
const newModels = {
  norvik415: model("Norvik 415", categoryOf(MEN, "Półbuty"), "41:10 42:12 43:12 44:12 45:10 46:6", 3, 0, "2026-12-08"),
  lavora2207: model("Lavora 2207", categoryOf(WOMEN, "Botki"), "36:8 37:10 38:12 39:12 40:10 41:6", 2, 0, "2026-12-08"),
  domisia118: model("Domisia 118", categoryOf(WOMEN, "Kapcie"), "36:6 37:8 38:10 39:10 40:8 41:4", 1, 0, "2026-12-07"),
  pikolo77: model("Pikolo 77", categoryOf(KIDS, "Śniegowce"), "25:6 26:6 27:6 28:6 29:6 30:6", 6, 0, "2026-12-05"),
  norvik820: model("Norvik 820", categoryOf(MEN, "Trzewiki"), "41:6 42:9 43:10 44:9 45:7 46:4", 2, 0, "2026-12-05"),
  veltoTrek: model("Velto Trek", categoryOf(MEN, "Sneakersy"), "41:2 42:4 43:5 44:3 45:0 46:1", 1, 0, "2026-10-14"),
  lavoraAda: model("Lavora Ada", categoryOf(WOMEN, "Kozaki"), "36:1 37:3 38:4 39:4 40:2 41:0", 1, 0, "2026-10-02"),
  pikoloSet: model("Pikolo Set", categoryOf(KIDS, "Halówki"), "31:3 32:4 33:5 34:4 35:5 36:3", 1, 0, "2026-12-04"),
  norvik398: model("Norvik 398", categoryOf(MEN, "Półbuty"), "41:0 42:0 43:0 44:0 45:5 46:4", 1, 0, "2026-11-28"),
};

// biome-ignore format: short lists
const proposals: Proposal[] = [
  proposal("new", newModels.norvik415, [["Norvik 812"], ["Velto 21"], ["Domisia 340", "Domisia Filc"], ["Norvik Alp"]], {
    automaticBundles: [
      {
        id: "bac2128a-ec95-4d19-a241-d8be7001b8b8",
        with: "pasta do butów czarna 75 ml",
        offerIds: offerIdsOf(newModels.norvik415),
        deleted: false,
        otherModels: [{ key: candidate("Norvik 812").key, name: "Trzewiki męskie Norvik 812" }],
      },
    ],
  }),
  proposal("new", newModels.lavora2207, [["Lavora Nela"], ["Velto Mia"], ["Domisia Miś"], ["Lavora Frost"]], {
    automaticBundles: [
      {
        id: "0d6f7b1e-2f43-4b0c-9d53-6a1f0e7c2b11",
        with: "wkładki żelowe damskie",
        offerIds: offerIdsOf(newModels.lavora2207),
        deleted: false,
        otherModels: [],
      },
    ],
  }),
  proposal("new", newModels.domisia118, [["Lavora 2190"], ["Lavora Nela"], ["Velto Mia"], ["Lavora Frost"]]),
  proposal("new", newModels.pikolo77, [["Pikolo Leo"], ["Pikolo Dino"], ["Velto Kid"], ["Velto Hala", "Pikolo Gol"]], {
    parts: [
      part(1, newModels.pikolo77.colours.slice(0, 3)),
      part(2, newModels.pikolo77.colours.slice(3)),
    ],
  }),
  proposal("new", newModels.norvik820, [["Norvik Alp"], ["Velto 21"], ["Domisia 340", "Domisia Filc"]]),
  proposal("older", newModels.veltoTrek, [["Tamaro 63"], ["Norvik Alp"], ["Domisia 340"], ["Norvik 402"]]),
  proposal("older", newModels.lavoraAda, [["Lavora 2144"], ["Domisia 205"], ["Velto Mia"], ["Lavora Frost"]]),
  proposal("attention", newModels.pikoloSet, [["Velto Junior"]]),
  proposal("attention", newModels.norvik398, [["Norvik 812"], ["Tamaro Runa"], ["Norvik Alp"]], {
    coveredOffers: ["41", "42", "43", "44"].map((size) => ({ colour: "czarny", size })),
  }),
];

// ---------- The check ----------

const brokenBundles: BrokenBundle[] = [
  {
    bundleId: "1a5f0c7e-93d4-4c55-8a0e-5f2b7d9c1e01",
    modelName: "Norvik 377",
    category: categoryOf(MEN, "Trzewiki"),
    offerCount: 12,
    soldOut: [{ category: "Kapcie", products: ["Domisia 301"] }],
    href: "https://allegro.pl/oferta/17600000001",
  },
  {
    bundleId: "1a5f0c7e-93d4-4c55-8a0e-5f2b7d9c1e02",
    modelName: "Lavora 2098",
    category: categoryOf(WOMEN, "Botki"),
    offerCount: 6,
    soldOut: [
      { category: "Kozaki", products: ["Tamaro Iga"] },
      { category: "Śniegowce", products: ["Lavora Polar"] },
    ],
    href: "https://allegro.pl/oferta/17600000002",
  },
  {
    bundleId: "1a5f0c7e-93d4-4c55-8a0e-5f2b7d9c1e03",
    modelName: "Pikolo 41",
    category: categoryOf(KIDS, "Trampki"),
    offerCount: 8,
    soldOut: [{ category: null, products: ["pasta do butów bezbarwna 75 ml"] }],
    href: "https://allegro.pl/oferta/17600000003",
  },
];

const check: CheckSummary = {
  id: CHECK_ID,
  season: "zima",
  by: ANNA,
  finishedAt: CHECKED_AT,
  categoriesWithoutSeason: [],
  modelsWithoutCategory: 3,
  brokenBundles: [],
};

// ---------- Publishing ----------

type Progress = Pick<ActionItem, "state"> & Partial<ActionItem>;

/** The parts of the proposals sent in the mockup, in its order, and what happened to each. */
function publishing(
  state: ActionSummary["state"],
  progress: Array<[proposal: Proposal, number: number, Progress]>,
  /** Their automatic bundles are gone, also when the new one was not created. */
  deletedOf: Proposal[] = [],
): { view: BundlesView; action: ActionSummary; items: ActionItem[] } {
  const items = progress.map(([sent, number, result], index): ActionItem => {
    const { name, category: itsCategory } = sent.model;
    return {
      key: partItemKey(sent.key, number),
      index,
      name:
        sent.parts.length > 1
          ? `${name}, zestaw ${number} z ${sent.parts.length}`
          : name,
      description: `${itsCategory.name} ${itsCategory.rootCategory.split(" ")[1]}`,
      href: proposalHref(sent.key),
      attempts: 1,
      updatedAt: STARTED_AT,
      ...result,
    };
  });
  const stateOf = (key: string, number: number) =>
    items.find((item) => item.key === partItemKey(key, number))?.state;
  const isPublished = (state: ItemState | undefined) =>
    state === "succeeded" || state === "warning";
  const count = (wanted: ItemState) =>
    items.filter((item) => item.state === wanted).length;
  return {
    view: {
      ...ready,
      proposals: proposals
        .map((item) => ({
          ...item,
          automaticBundles: item.automaticBundles.map((bundle) => ({
            ...bundle,
            deleted: deletedOf.includes(item),
          })),
          parts: item.parts.map((itsPart) => {
            const result = stateOf(item.key, itsPart.number);
            return {
              ...itsPart,
              sentOfferIds:
                result && result !== "waiting" ? itsPart.offerIds : null,
              sentVersion: result && result !== "waiting" ? item.version : null,
              published: isPublished(result),
            };
          }),
        }))
        .filter((item) => item.parts.some((itsPart) => !itsPart.published)),
      publishingItemKeys: items
        .filter((item) => ["waiting", "running"].includes(item.state))
        .map((item) => item.key),
    },
    items,
    action: {
      id: `publish-${state}`,
      type: PUBLISH_OPERATION_TYPE,
      title: "Publikacja zestawów",
      author: ANNA,
      startedAt: STARTED_AT,
      progressAt: STARTED_AT,
      ...(state === "running" ? {} : { finishedAt: STARTED_AT + 60_000 }),
      state,
      total: items.length,
      counts: {
        waiting: count("waiting"),
        running: count("running"),
        retrying: count("retrying"),
        succeeded: count("succeeded"),
        warning: count("warning"),
        data_error: count("data_error"),
        transient_error: count("transient_error"),
        needs_check: count("needs_check"),
        skipped: count("skipped"),
      },
    },
  };
}

const ready: BundlesView = {
  defaultSeason: "zima",
  check,
  checkState: { status: "idle" },
  proposals,
  candidates,
  publishingItemKeys: [],
};
const neverChecked: BundlesView = {
  ...ready,
  check: null,
  proposals: [],
  candidates: [],
};

const [norvik415, lavora2207, domisia118, pikolo77, norvik820] = proposals;
const succeeded: Progress = { state: "succeeded" };
const fixProposal = (item: Proposal) => ({
  key: item.key,
  label: "Popraw propozycję",
  href: proposalHref(item.key),
});

/** The states of the mockup in which something was published: the view and the action of F9 next to it. */
export const bundleActions = {
  publishing: publishing("running", [
    [norvik415, 1, succeeded],
    [lavora2207, 1, succeeded],
    [domisia118, 1, { state: "running" }],
    [pikolo77, 1, { state: "running" }],
    [pikolo77, 2, { state: "waiting" }],
    [norvik820, 1, { state: "waiting" }],
  ]),
  published: publishing("succeeded", [
    [norvik415, 1, succeeded],
    [lavora2207, 1, succeeded],
    [domisia118, 1, succeeded],
    [pikolo77, 1, succeeded],
    [pikolo77, 2, succeeded],
    [norvik820, 1, succeeded],
  ]),
  partlyFailed: publishing(
    "failed",
    [
      [norvik415, 1, succeeded],
      [pikolo77, 1, succeeded],
      [
        lavora2207,
        1,
        {
          state: "data_error",
          reason:
            "Oferta „Kozaki Lavora Nela 38” zakończyła się w trakcie publikacji. Automatyczny zestaw Allegro jest już usunięty, więc model nie ma teraz żadnego zestawu.",
          fix: fixProposal(lavora2207),
        },
      ],
      [
        norvik820,
        1,
        {
          state: "data_error",
          reason:
            "Oferty „Domisia 340 41” i „Domisia 340 42” mają w Allegro ten sam produkt, a w zestawie może być tylko jedna. Niczego nie zmieniliśmy.",
          fix: fixProposal(norvik820),
        },
      ],
      [
        pikolo77,
        2,
        {
          state: "transient_error",
          attempts: 3,
          reason: "Allegro nie odpowiada",
        },
      ],
      [
        domisia118,
        1,
        {
          state: "warning",
          warning: {
            text: "Zestaw powstał, ale nie wyświetla się w rozmiarze 38.",
            buttonLabel: "Wyświetl we wszystkich",
          },
        },
      ],
    ],
    [lavora2207],
  ),
};

/** The page in every state of the mockup. The tab, the choice and the windows are states of the page. */
export const bundlesViews = {
  ready,
  /** With a correction: "Przygotuj propozycje" asks first. */
  edited: {
    ...ready,
    proposals: proposals.map((item) =>
      item === norvik820 ? { ...item, version: 2, edited: true } : item,
    ),
  },
  publishing: bundleActions.publishing.view,
  published: bundleActions.published.view,
  partlyFailed: bundleActions.partlyFailed.view,
  brokenBundles: { ...ready, check: { ...check, brokenBundles } },
  missingSeasons: {
    ...ready,
    check: {
      ...check,
      categoriesWithoutSeason: [
        { id: "category-21", name: "mokasyny", rootCategory: MEN },
        { id: "category-22", name: "espadryle", rootCategory: WOMEN },
        { id: "category-23", name: "japonki", rootCategory: WOMEN },
        { id: "category-24", name: "obuwie robocze", rootCategory: MEN },
      ],
    },
  },
  neverChecked,
  checking: { ...neverChecked, checkState: { status: "running" } },
  checkingAgain: { ...ready, checkState: { status: "running" } },
  allHaveBundles: { ...ready, proposals: [] },
  checkFailed: {
    ...neverChecked,
    checkState: {
      status: "failed",
      failedAt: "2026-12-10T09:30:00+01:00",
      season: "zima",
    },
  },
} satisfies Record<string, BundlesView>;

// ---------- The automation (mockup/automat-a.html) ----------

const NIGHT_RUN = "1a2b3c4d-5e6f-4a7b-8c9d-0e1f2a3b4c5d";
const OLDER_RUN = "2b3c4d5e-6f7a-4b8c-9d0e-1f2a3b4c5d6e";
const PANEL_RUN = "3c4d5e6f-7a8b-4c9d-8e1f-2a3b4c5d6e7f";

const NO_SKIPPED = { edited: 0, partial: 0, categories: 0, active: 0 };

const night: AutomationRun = {
  runId: NIGHT_RUN,
  trigger: "night",
  startedAt: "2026-12-18T04:00:00+01:00",
  finishedAt: "2026-12-18T04:03:10+01:00",
  season: "zima",
  status: "done",
  created: 12,
  removed: 8,
  unpublishedModels: 0,
  skipped: { edited: 1, partial: 1, categories: 1, active: 0 },
  skippedModels: [
    { key: "m00000000000000b1", name: "Norvik 820", reason: "edited" },
    { key: "m00000000000000b2", name: "Lavora 2301", reason: "partial" },
    { key: "m00000000000000b3", name: "Halwin 12", reason: "categories" },
  ],
  error: null,
};
const unchanged = { ...night, created: 0, removed: 0 };

const luna: AutomationIssue = {
  key: "m00000000000000a1",
  name: "Śniegowce Luna",
  failedAt: "2026-12-17T04:02:00+01:00",
  runId: OLDER_RUN,
  kind: "failed",
  reasons: [
    "Allegro nie przyjęło zestawu. Automatyczny zestaw Allegro jest już usunięty, więc model nie ma teraz żadnego zestawu.",
  ],
  next: "too_old",
  href: "https://allegro.pl/oferta/17500009001",
};
const mira: AutomationIssue = {
  key: "m00000000000000a2",
  name: "Botki Mira",
  failedAt: "2026-12-18T04:02:00+01:00",
  runId: NIGHT_RUN,
  kind: "failed",
  reasons: [
    "Oferta „Kozaki Lavora Nela 38” zakończyła się w trakcie publikacji. Automatyczny zestaw Allegro jest już usunięty, więc model nie ma teraz żadnego zestawu.",
  ],
  next: "night",
  href: "https://allegro.pl/oferta/17500009002",
};
const atlas: AutomationIssue = {
  key: "m00000000000000a3",
  name: "Trzewiki Atlas",
  failedAt: "2026-12-18T04:02:30+01:00",
  runId: NIGHT_RUN,
  kind: "unconfirmed",
  reasons: ["Allegro nie odpowiada. Nie wiadomo, czy zestaw powstał."],
  next: "night",
  href: "https://allegro.pl/oferta/17500009003",
};
const hidden: AutomationIssue = {
  ...atlas,
  key: "m00000000000000a4",
  name: "Trzewiki Boran",
  kind: "warning",
  reasons: ["Zestaw powstał, ale nie wyświetla się w rozmiarze 38."],
  next: "warning",
};

const idle: BundleAutomationView = {
  season: "zima",
  nextNight: "tomorrow",
  settings: { enabled: true, lastRun: night },
  state: { status: "idle" },
  issues: [luna],
};
const withRun = (
  lastRun: AutomationRun | null,
  change: Partial<BundleAutomationView> = {},
): BundleAutomationView => ({
  ...idle,
  settings: { enabled: true, lastRun },
  ...change,
});

/** The automation in every state of its mockup. The open list of models and the windows are states of the page. */
export const automationViews = {
  idle,
  first: {
    ...idle,
    settings: { enabled: false, lastRun: null },
    issues: [],
  },
  off: {
    ...idle,
    settings: { enabled: false, lastRun: night },
    issues: [luna, { ...mira, runId: OLDER_RUN, next: "off" }],
  },
  checking: { ...idle, state: { status: "checking" } },
  ready: {
    ...idle,
    state: {
      status: "ready",
      preview: {
        runId: PANEL_RUN,
        bundles: 6,
        models: 5,
        removals: 4,
        otherModels: [
          "Trzewiki męskie Norvik 812",
          "Botki damskie Lavora 2098",
        ],
        skipped: 3,
      },
    },
  },
  expired: { ...idle, state: { status: "expired" } },
  publishing: withRun(
    {
      ...night,
      runId: PANEL_RUN,
      trigger: "panel",
      startedAt: "2026-12-18T09:20:00+01:00",
      finishedAt: null,
      status: "running",
      created: 2,
      removed: 1,
    },
    { state: { status: "publishing", finished: 2, total: 6 } },
  ),
  manualPublishing: { ...idle, state: { status: "manual", work: "publish" } },
  manualCheck: { ...idle, state: { status: "manual", work: "check" } },
  nothingNew: withRun({
    ...unchanged,
    skipped: NO_SKIPPED,
    skippedModels: [],
  }),
  allSkipped: withRun(unchanged),
  partial: withRun(
    { ...night, status: "partial", created: 11, unpublishedModels: 1 },
    { issues: [mira, luna] },
  ),
  unconfirmed: withRun(
    { ...night, status: "partial", created: 11, unpublishedModels: 1 },
    { issues: [atlas, luna] },
  ),
  warning: withRun(night, { issues: [hidden] }),
  failed: withRun({
    ...night,
    status: "failed",
    created: null,
    removed: null,
    unpublishedModels: null,
    skipped: null,
    skippedModels: [],
    error: "Nie udało się pobrać wszystkich zestawów z Allegro.",
  }),
  /** Switched on, but "Akcje w tle" cannot be read. */
  issuesUnknown: { ...idle, state: null, issues: null },
  oneFixed: withRun({ ...night, created: 1, removed: 0 }),
  settingsUnknown: { ...idle, settings: null },
} satisfies Record<string, BundleAutomationView>;
