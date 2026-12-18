import { describe, expect, it } from "vitest";
import type { AllegroProductParameter } from "@/modules/catalog/schemas";
import {
  finishedVersion,
  type ParametersProposal,
  parametersOutput,
  readParametersProposal,
  recognizedNothing,
  selectAiFields,
  selectAiPhotos,
} from "@/modules/drafts/parametersProposal";
import type { ProductDraft } from "@/modules/drafts/schemas";

type Change = Partial<
  Pick<AllegroProductParameter, "type" | "required" | "restrictions">
> & {
  /** `dependsOnValueIds` by value. The id of a value is "<parameter>:<value>". */
  needs?: Record<string, string[]>;
};

const parameter = (
  name: string,
  values: string[],
  { needs, ...change }: Change = {},
): AllegroProductParameter => ({
  id: name,
  name,
  type: "dictionary",
  required: true,
  requiredIf: null,
  displayedIf: null,
  unit: null,
  restrictions: { multipleChoices: false },
  dictionary: values.map((value) => ({
    id: `${name}:${value}`,
    value,
    dependsOnValueIds: needs?.[value] ?? [],
  })),
  ...change,
});

const many = { multipleChoices: true };

// In the order of Allegro: an optional one first, to see that the required ones are read before it.
const PARAMETERS = [
  parameter("Płeć", ["kobieta", "dziewczynka"], {
    required: false,
    restrictions: many,
  }),
  parameter("Marka", ["Nike", "Lavora", "Bez marki"]),
  parameter("Zapięcie", ["sznurowane", "rzep", "klamra", "wsuwane", "zamek"]),
  parameter("Materiał zewnętrzny", ["skóra", "tkanina"]),
  parameter("Wysokość obcasa", [], { type: "float" }),
  parameter("Długość paska", ["krótki", "długi"], {
    required: false,
    needs: { krótki: ["Zapięcie:klamra"], długi: ["Zapięcie:klamra"] },
  }),
];

type DraftValues = Pick<ProductDraft, "brand" | "parameters" | "features">;

const draft = (change: Partial<DraftValues> = {}): DraftValues => ({
  brand: " lavora ",
  parameters: { required: {}, optional: {} },
  features: [],
  ...change,
});

const answer = (
  status: "VALUE" | "ASK" | "SKIP",
  values: string[] = [],
  question = "",
) => ({ status, values, question });

const output = (
  parameters: Record<string, ReturnType<typeof answer>>,
  features: string[] = [],
) => ({
  parameters: Object.fromEntries(
    Object.entries(parameters).map(([name, field]) => [`p_${name}`, field]),
  ),
  features,
});

const bare = (name: string, required = true) => ({
  name,
  required,
  text: null,
  candidates: [],
});
const brand = { name: "Marka", value: "Lavora" };
/** The required fields of an empty version, besides the brand. */
const unanswered = [
  bare("Zapięcie"),
  bare("Materiał zewnętrzny"),
  bare("Wysokość obcasa"),
];

describe("reading a version of parameters", () => {
  it("gives proposals and questions by the table of the spec", () => {
    const cases: Array<
      [string, unknown, DraftValues, Partial<ParametersProposal>]
    > = [
      [
        "unreadable",
        "x",
        draft(),
        { proposals: [brand], features: [], questions: unanswered },
      ],
      [
        "values, a material and a feature outside the five",
        output(
          {
            Zapięcie: answer("VALUE", ["rzep"]),
            Płeć: answer("VALUE", ["kobieta", "dziewczynka"]),
            "Materiał zewnętrzny": answer("VALUE", ["skóra"]),
          },
          ["wodoodporne", "eleganckie"],
        ),
        draft(),
        {
          proposals: [
            brand,
            { name: "Zapięcie", value: "rzep" },
            { name: "Płeć", value: ["kobieta", "dziewczynka"] },
          ],
          features: ["eleganckie"],
          questions: [
            {
              name: "Materiał zewnętrzny",
              required: true,
              text: null,
              candidates: ["skóra"],
            },
            bare("Wysokość obcasa"),
          ],
        },
      ],
      [
        "several values of a single choice, and a question with too many",
        output({
          Zapięcie: answer("VALUE", ["rzep", "zamek"]),
          "Materiał zewnętrzny": answer("ASK", ["skóra"], "x".repeat(201)),
          Płeć: answer("ASK", ["kobieta"], "Dla kogo?"),
        }),
        draft(),
        {
          proposals: [brand],
          questions: [
            {
              name: "Zapięcie",
              required: true,
              text: null,
              candidates: ["rzep", "zamek"],
            },
            {
              name: "Materiał zewnętrzny",
              required: true,
              text: null,
              candidates: ["skóra"],
            },
            bare("Wysokość obcasa"),
            {
              name: "Płeć",
              required: false,
              text: "Dla kogo?",
              candidates: ["kobieta"],
            },
          ],
        },
      ],
      [
        "at most 4 candidates, all from the list",
        output({
          Zapięcie: answer(
            "ASK",
            ["haftka", "rzep", "klamra", "wsuwane", "zamek", "sznurowane"],
            "Jak się zapina?",
          ),
          Płeć: answer("VALUE", ["chłopiec"]),
        }),
        draft(),
        {
          proposals: [brand],
          questions: [
            {
              name: "Zapięcie",
              required: true,
              text: "Jak się zapina?",
              candidates: ["rzep", "klamra", "wsuwane", "zamek"],
            },
            bare("Materiał zewnętrzny"),
            bare("Wysokość obcasa"),
          ],
        },
      ],
      [
        "a dependent value next to a proposed one",
        output({
          Zapięcie: answer("VALUE", ["klamra"]),
          "Długość paska": answer("VALUE", ["długi"]),
        }),
        draft(),
        {
          proposals: [
            brand,
            { name: "Zapięcie", value: "klamra" },
            { name: "Długość paska", value: "długi" },
          ],
        },
      ],
      [
        "a dependent value against a filled one, filled fields and a brand off the list",
        output({
          Zapięcie: answer("VALUE", ["klamra"]),
          "Długość paska": answer("VALUE", ["długi"]),
        }),
        draft({
          brand: "Inna",
          parameters: { required: { Zapięcie: "rzep" }, optional: {} },
          features: ["lekkie"],
        }),
        {
          proposals: [],
          features: [],
          questions: [
            bare("Marka"),
            bare("Materiał zewnętrzny"),
            bare("Wysokość obcasa"),
          ],
        },
      ],
      [
        "an empty brand",
        "x",
        draft({ brand: " " }),
        {
          proposals: [{ name: "Marka", value: "Bez marki" }],
          questions: unanswered,
        },
      ],
    ];

    for (const [name, saved, values, expected] of cases)
      expect(
        readParametersProposal({
          output: saved,
          parameters: PARAMETERS,
          draft: values,
        }),
        name,
      ).toMatchObject(expected);
  });

  it("recognizes nothing in a version with only the brand of the code", () => {
    expect(recognizedNothing({ output: "x", parameters: PARAMETERS })).toBe(
      true,
    );
  });

  it("is finished when nothing waits, and edited when a proposed value was changed", () => {
    const saved = output(
      {
        Zapięcie: answer("VALUE", ["rzep"]),
        Płeć: answer("VALUE", ["kobieta", "dziewczynka"]),
        "Materiał zewnętrzny": answer("ASK", ["skóra"], "Z czego?"),
      },
      ["eleganckie", "ciepłe"],
    );
    const accepted = draft({
      parameters: {
        required: {
          Marka: "Nike",
          Zapięcie: "rzep",
          "Materiał zewnętrzny": "tkanina",
          "Wysokość obcasa": "4",
        },
        optional: { Płeć: ["dziewczynka", "kobieta"] },
      },
      features: ["ciepłe", "eleganckie"],
    });
    const finished = (values: DraftValues, version: unknown = saved) =>
      finishedVersion({
        output: version,
        parameters: PARAMETERS,
        draft: values,
      });

    // The brand and the answers to questions do not count as edits.
    expect(finished(accepted)).toEqual({ edited: false });
    expect(
      finished({
        ...accepted,
        parameters: {
          ...accepted.parameters,
          optional: { Płeć: ["kobieta"] },
        },
      }),
    ).toEqual({ edited: true });
    expect(finished({ ...accepted, features: ["lekkie"] })).toEqual({
      edited: true,
    });
    // A cleared proposal waits again.
    expect(finished({ ...accepted, features: [] })).toBeNull();
    // A version without anything is not accepted by itself.
    expect(finished(accepted, output({}))).toBeNull();
  });
});

describe("what goes to the model", () => {
  const list = (length: number) =>
    Array.from({ length }, (_, index) => `${index}`);

  it("takes empty lists of values within the limits, required ones first", () => {
    const parameters = [
      parameter("Opcjonalny", list(10), { required: false }),
      parameter("Marka", ["Lavora"]),
      parameter("Rozmiar US", list(2)),
      parameter("Wypełniony", list(2)),
      parameter("Liczba", [], { type: "integer" }),
      parameter("Pusta", []),
      parameter("Za długa", list(101)),
      // 8 fields of 100 values cost 824, so 74 more values do not fit and 73 do.
      ...Array.from({ length: 8 }, (_, index) =>
        parameter(`Wkładka ${index}`, list(100)),
      ),
      parameter("Nie mieści się", list(74)),
      parameter("Mieści się", list(73)),
    ];
    const fields = selectAiFields(
      parameters,
      draft({
        parameters: { required: { Wypełniony: "0" }, optional: {} },
      }),
    );

    expect(fields.map(({ name }) => name)).toEqual([
      ...Array.from({ length: 8 }, (_, index) => `Wkładka ${index}`),
      "Mieści się",
    ]);
    expect(fields[0]).toMatchObject({ askOnly: true, multiple: false });
    expect(fields.at(-1)).toMatchObject({ askOnly: false });
  });

  it("accepts from the model only values of the lists, with every field", () => {
    const schema = parametersOutput({
      fields: [
        {
          id: "1",
          name: "Zapięcie",
          multiple: false,
          askOnly: false,
          values: ["rzep", "zamek"],
        },
      ],
      withFeatures: false,
    });
    const field = { status: "VALUE", values: ["rzep"], question: "" };

    expect(schema.safeParse({ parameters: { p_1: field } }).success).toBe(true);
    for (const parameters of [
      { p_1: { ...field, values: ["haftka"] } },
      { p_1: { ...field, question: null } },
      {},
    ])
      expect(schema.safeParse({ parameters }).success).toBe(false);
  });

  it("takes 4 photos of the first color and 2 of the next ones, without AI photos and missing files", () => {
    const color = (id: string, photoIds: string[]) => ({
      id,
      color: "biały",
      title: "",
      photoIds,
    });
    const colors = [
      color("a", ["ai", "uploading", "a1", "a2", "gone", "a3", "a4", "a5"]),
      color("b", ["b1", "b2", "b3"]),
    ];
    const photos = Object.fromEntries(
      colors
        .flatMap(({ photoIds }) => photoIds)
        .filter((id) => id !== "gone")
        .map((id) => [
          id,
          {
            thumbPath: id,
            state:
              id === "uploading"
                ? ("uploading" as const)
                : id === "a1"
                  ? ("failed" as const)
                  : ("ready" as const),
            ...(id === "ai"
              ? { ai: { kind: "use" as const, format: "square" as const } }
              : {}),
          },
        ]),
    );

    expect(selectAiPhotos({ colors }, photos)).toEqual([
      "a1",
      "a2",
      "a3",
      "a4",
      "b1",
      "b2",
    ]);
  });
});
