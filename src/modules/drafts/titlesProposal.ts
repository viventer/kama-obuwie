import { z } from "zod";
import { allegroParametersToSkip } from "@/modules/catalog/constants";
import { ProposalFixSchema } from "@/server/ai/schemas";
import { hasOnlyFakeLeather, titleSaysLeather } from "./leather";
import { hasValue } from "./parameters";
import {
  type DraftColor,
  DraftIdSchema,
  type DraftPhoto,
  type ProductDraft,
} from "./schemas";
import {
  MIN_TITLE_LENGTH,
  type StageContext,
  sizesOf,
  titleLimit,
} from "./stages";

/** The rules of AI titles (F3 spec §3 and §5), shared by the task and the card. */

/** Built only on the server. Waits in Redis as JSON. */
export type TitlesInput = {
  category: string;
  brand: string;
  /** One of the similar titles has the brand, or the person asked for it. */
  mentionBrand: boolean;
  /** The main color, not the shade. */
  color: string;
  /** A popular color, or the person asked for it. */
  mentionColor: boolean;
  /** Filled in parameters and features, one value each. */
  facts: { name: string; value: string }[];
  /** The title of another color of the model. */
  patternTitle: string | null;
  similarTitles: string[];
  minLength: number;
  maxLength: number;
  /** Of a correction. The engine adds it to the prompt; here it is for the rules. */
  instruction: string | null;
  /** The instructions that led to the corrected version, the newest first. Only for the rules. */
  earlierInstructions: string[];
  /** Storage paths of previews. */
  images: string[];
};

/** All the browser sends: the server reads everything else from the saved draft. */
export const GenerateTitlesSchema = z.object({
  draftId: DraftIdSchema,
  colorId: DraftIdSchema,
  fix: ProposalFixSchema.optional(),
});
export type GenerateTitlesInput = z.output<typeof GenerateTitlesSchema>;

/** `n` is the version the title was chosen from. */
export const AcceptTitleSchema = z.object({
  draftId: DraftIdSchema,
  colorId: DraftIdSchema,
  n: z.number().int().positive(),
});
export type AcceptTitleInput = z.output<typeof AcceptTitleSchema>;

/** How the card reads a saved version. */
export const TitlesVersionSchema = z.object({ titles: z.array(z.string()) });

export const titleSubjectKey = (draftId: string, colorId: string): string =>
  `draft_${draftId}_title_${colorId}`;

/** The most frequent ones in our titles. Another word says more than a rare color. */
const POPULAR_COLORS = [
  "czarny",
  "biały",
  "brązowy",
  "różowy",
  "granatowy",
  "beżowy",
];

export const isPopularColor = (color: string): boolean =>
  POPULAR_COLORS.includes(color.trim().toLowerCase());

/** Shorter than the limit of a person, so the title still fits when somebody adds a word. */
const AI_LENGTH = { min: 60, max: 69 };

/** After "krócej" a title may be short, so a correction has only the minimum of Allegro. */
export function titleLengths(
  sizingTable: StageContext["sizingTable"],
  { isFix }: { isFix: boolean },
): { minLength: number; maxLength: number } {
  const maxLength = Math.min(AI_LENGTH.max, titleLimit(sizesOf(sizingTable)));
  return {
    minLength: isFix ? MIN_TITLE_LENGTH : Math.min(AI_LENGTH.min, maxLength),
    maxLength,
  };
}

/** The minimum of Allegro. */
const MIN_WORDS = 3;

const PHOTOS = 2;

/** Previews of the first photos of the color that were not made by AI. */
export const selectTitlePhotos = (
  color: Pick<DraftColor, "photoIds">,
  photos: ReadonlyMap<string, Pick<DraftPhoto, "thumbPath" | "state" | "ai">>,
): string[] =>
  color.photoIds
    .flatMap((id) => photos.get(id) ?? [])
    .filter(({ state, ai }) => state !== "uploading" && !ai)
    .slice(0, PHOTOS)
    .map(({ thumbPath }) => thumbPath);

/** Digits are out, because they look like a size. */
const NOT_ALLOWED = /[^a-ząćęłńóśźż \-/&,.]/i;

/** The help of Allegro bans them in a title: words like "okazja" or "hit", prices, delivery and invoices. */
const ADVERTISING =
  /(?<!\p{L})(?:tani|najta|okazj|nowoś|promocj|wyprzeda|przecen|obniżk|rabat|gratis|darmow|bestsel|wysyłk|dostaw|faktur|(?:hit|zł|cen[aęyąo]|cenie)(?!\p{L}))/iu;

/** Each value of a multiple choice on its own: "naturalna" next to "ekologiczna" is not fake leather. */
export function factsOf({
  parameters,
  features,
}: Pick<ProductDraft, "parameters" | "features">): TitlesInput["facts"] {
  const filled = [
    ...Object.entries(parameters.required),
    ...Object.entries(parameters.optional),
  ];
  return [
    ...filled.flatMap(([name, value]) =>
      !hasValue(value) || allegroParametersToSkip.includes(name)
        ? []
        : [value].flat().map((item) => ({
            name,
            value:
              typeof item === "boolean" ? (item ? "tak" : "nie") : String(item),
          })),
    ),
    ...features.map((value) => ({ name: "Cechy", value })),
  ];
}

/** Stems of features that have to come from the data of the model, written as `plain` does. */
export const FEATURES = [
  "skor",
  "zamsz",
  "nubuk",
  "wodoodporn",
  "wodoszczeln",
  "nieprzemakaln",
  "ociepl",
  "polsk",
  "zdrowotn",
  "ortopedyczn",
  "antyposlizg",
].map((stem) => ({ stem, said: new RegExp(`(?<!nie\\s?)${stem}`) }));

/** Without Polish letters and hyphens, so "anty-poślizgowe" and "antyposlizgowe" are the same word. */
export const plain = (text: string): string =>
  text
    .toLowerCase()
    .normalize("NFD")
    .replace(/\p{M}|-/gu, "")
    .replaceAll("ł", "l");

export const NEGATIVE = /^(?:nie|brak|bez)(?!\p{L})/iu;

/** The parts of an instruction that ask for something: "usuń słowo skórzane" does not say that the shoe is leather. */
export const wishesOf = (instruction: string): string =>
  instruction
    .split(/[,.;!?\n]|(?<!\p{L})(?:ale|tylko|lecz)(?!\p{L})/iu)
    .filter(
      (part) =>
        !/(?<!\p{L})(?:nie|bez|usuń|usun|wyrzuć|skreśl)(?!\p{L})/iu.test(part),
    )
    .join("\n");

/** The newest instruction about a thing decides: "usuń wodoodporne" takes back an earlier "dopisz wodoodporne". */
function asksFor(
  instructions: string[],
  isAbout: (plainText: string) => boolean,
  wants = isAbout,
): boolean {
  const newest = instructions.find((text) => isAbout(plain(text)));
  return newest !== undefined && wants(plain(wishesOf(newest)));
}

export const brandPattern = (brand: string, flags = "iu") =>
  new RegExp(
    `(?<!\\p{L})${brand.trim().replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}(?!\\p{L})`,
    flags,
  );

export const hasBrand = (title: string, brand: string): boolean =>
  brand.trim() !== "" && brandPattern(brand).test(title);

/** What a person asks for wins over the rule about the brand (F3 spec §10). */
export const asksForBrand = (instructions: string[], brand: string): boolean =>
  asksFor(
    instructions,
    (text) =>
      /(?<!\p{L})mark[aei](?!\p{L})/u.test(text) ||
      hasBrand(text, plain(brand)),
  );

/** The same for a color that is not popular, in any form: "bordowy", "bordowe". */
export function asksForColor(instructions: string[], color: string): boolean {
  const stem = plain(color.trim()).slice(0, -1);
  return asksFor(
    instructions,
    (text) =>
      /(?<!\p{L})kolor/u.test(text) || (stem !== "" && text.includes(stem)),
  );
}

const tidy = (title: string): string =>
  title.normalize("NFC").trim().replace(/\s+/g, " ");

/** The titles that keep every rule of spec §5, in the order of the model. */
/** The facts and a title of the same model, as `plain` text the stems of `FEATURES` are looked for in. */
export const coveredText = (
  facts: TitlesInput["facts"],
  patternTitle: string | null,
): string =>
  plain(
    [
      // "Wodoodporne: nie" is not a waterproof shoe.
      ...facts
        .filter(({ value }) => !NEGATIVE.test(value.trim()))
        .flatMap(({ name, value }) => [name, value]),
      patternTitle ?? "",
    ].join("\n"),
  );

export function usableTitles(titles: string[], input: TitlesInput): string[] {
  const { brand, mentionBrand, facts, patternTitle } = input;
  const instructions = [
    ...(input.instruction === null ? [] : [input.instruction]),
    ...input.earlierInstructions,
  ];
  const covered = coveredText(facts, patternTitle);
  const uncovered = FEATURES.filter(
    ({ stem, said }) =>
      !said.test(covered) &&
      !asksFor(
        instructions,
        (text) => text.includes(stem),
        (text) => said.test(text),
      ),
  );
  const isFakeLeather =
    hasOnlyFakeLeather(facts.map(({ value }) => value)) &&
    !asksFor(instructions, (text) => text.includes("skor"), titleSaysLeather);

  const isUsable = (title: string): boolean => {
    const text = plain(title);
    const withoutBrand =
      mentionBrand && brand.trim()
        ? title.replace(brandPattern(brand, "giu"), "")
        : title;
    return (
      title.length >= input.minLength &&
      title.length <= input.maxLength &&
      title.split(" ").length >= MIN_WORDS &&
      !NOT_ALLOWED.test(withoutBrand) &&
      !ADVERTISING.test(title) &&
      (mentionBrand || !hasBrand(title, brand)) &&
      !uncovered.some(({ stem }) => text.includes(stem)) &&
      !(isFakeLeather && titleSaysLeather(title))
    );
  };

  const seen = new Set<string>();
  return titles.map(tidy).filter((title) => {
    if (!isUsable(title) || seen.has(title.toLowerCase())) return false;
    seen.add(title.toLowerCase());
    return true;
  });
}

const SHOWN = 3;

/**
 * The answer of the model without the titles that break a rule, so the saved version is what the card shows and what a
 * correction calls "druga". The transformation does not change the schema sent to the model.
 */
export const titlesOutput = (input: TitlesInput) =>
  TitlesVersionSchema.transform(({ titles }) => ({
    titles: usableTitles(titles, input).slice(0, SHOWN),
  }));
