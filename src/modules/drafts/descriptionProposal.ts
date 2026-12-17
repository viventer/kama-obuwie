import { z } from "zod";
import { allegroParametersToSkip } from "@/modules/catalog/constants";
import { parseProductDescription } from "@/modules/catalog/productInfo";
import type { AllegroProductParameter } from "@/modules/catalog/schemas";
import { ProposalFixSchema } from "@/server/ai/schemas";
import { findOtherColorName } from "./colors";
import { SPECIFICATION_START, sectionText } from "./description";
import { callsFakeLeatherReal } from "./leather";
import { hasValue } from "./parameters";
import { DraftIdSchema, type DraftSection, type ProductDraft } from "./schemas";
import { NEGATIVE, wishesOf } from "./titlesProposal";

/** The rules of AI descriptions (F4 spec §5), shared by the tasks, the server and the card. */

/** A ready instruction, an own one, or the correction of the text that is already in the section. */
export const DESCRIPTION_COMMANDS = [
  "sales",
  "specification",
  "advantages",
  "own",
  "rewrite",
] as const;
export type DescriptionCommand = (typeof DESCRIPTION_COMMANDS)[number];
export type TextCommand = Exclude<DescriptionCommand, "specification">;

/** The commands a person writes something for. */
export const needsRequest = (command: DescriptionCommand): boolean =>
  command === "own" || command === "rewrite";

export const MAX_REQUEST_LENGTH = 500;

// ---------- What the browser sends ----------

/** With `fix` the command and the request come from the saved version, so the ones sent here are ignored (K13). */
export const GenerateDescriptionSchema = z
  .object({
    draftId: DraftIdSchema,
    sectionId: DraftIdSchema,
    command: z.enum(DESCRIPTION_COMMANDS),
    request: z.string().trim().max(MAX_REQUEST_LENGTH).default(""),
    fix: ProposalFixSchema.optional(),
  })
  .refine(
    ({ command, request, fix }) =>
      fix !== undefined || !needsRequest(command) || request !== "",
  );
export type GenerateDescriptionInput = z.output<
  typeof GenerateDescriptionSchema
>;

/** Sections whose text was just saved, with the version it came from. */
export const AcceptDescriptionsSchema = z.object({
  draftId: DraftIdSchema,
  sections: z
    .array(
      z.object({ sectionId: DraftIdSchema, n: z.number().int().positive() }),
    )
    .min(1)
    .max(50),
});
export type AcceptDescriptionsInput = z.output<typeof AcceptDescriptionsSchema>;

export const descriptionSubjectKey = (
  draftId: string,
  sectionId: string,
): string => `draft_${draftId}_desc_${sectionId}`;

// ---------- The input of the tasks, built only on the server ----------

export type DescriptionFact = {
  name: string;
  value: string;
  unit: string | null;
};

export type TextInput = {
  request: string;
  category: string;
  brand: string;
  /** Filled in parameters and features, one value each. */
  facts: DescriptionFact[];
  /** Only of "rewrite". Null also for a correction when the section has no text any more. */
  currentText: string | null;
  /** Accepted texts of the other sections, without the specification. */
  otherTexts: string[];
  similarTexts: string[];
  /** Storage paths of previews. */
  images: string[];
};

export type SpecificationInput = {
  category: string;
  parameters: DescriptionFact[];
};

// ---------- Answers of the models and saved versions ----------

/** Plain text: the tags are added by `sectionHtml`. */
const TextAnswerSchema = z.object({
  heading: z.string(),
  blocks: z.array(
    z.object({
      type: z.enum(["PARAGRAPH", "ADVANTAGE"]),
      lead: z.string(),
      text: z.string(),
    }),
  ),
});

/** How the card and the server read a saved version. `request`: the own instruction or the remark to the text. */
export const DescriptionVersionSchema = z.discriminatedUnion("command", [
  TextAnswerSchema.extend({
    command: z.enum(["sales", "advantages", "own", "rewrite"]),
    request: z.string(),
    /** Of "rewrite": the corrected text ended with a bold call to action, so the new one keeps it bold. */
    boldClosing: z.boolean().optional(),
  }),
  z.object({
    command: z.literal("specification"),
    rows: z.array(z.object({ name: z.string(), unit: z.string().nullable() })),
  }),
]);
export type DescriptionVersion = z.output<typeof DescriptionVersionSchema>;
type TextVersion = Exclude<DescriptionVersion, { command: "specification" }>;

export const ADVANTAGES_HEADING = "Najważniejsze zalety";
/** It makes a paragraph an advantage for the shop, so only the code writes it. */
const CHECKMARK = "✅";

const tidy = (text: string): string =>
  text
    .normalize("NFC")
    .replaceAll(CHECKMARK, "")
    .replaceAll("**", "")
    .replace(/\s+/g, " ")
    .trim();

/** The last line of the text to correct (`rewriteTextOf`) is bold as a whole and is not an advantage. */
const endsWithBoldLine = (text: string | null): boolean => {
  const lines = text?.split("\n") ?? [];
  const last = lines.at(-1) ?? "";
  return lines.length > 1 && /^\*\*[^*]+\*\*$/.test(last);
};

/** The saved version also knows its command and request. The schema sent to the model does not change. */
export const textOutput = (
  command: TextCommand,
  { request, currentText }: Pick<TextInput, "request" | "currentText">,
) =>
  TextAnswerSchema.transform(
    ({ heading, blocks }): TextVersion => ({
      command,
      request,
      ...(command === "rewrite" && endsWithBoldLine(currentText)
        ? { boldClosing: true }
        : {}),
      heading: command === "advantages" ? ADVANTAGES_HEADING : tidy(heading),
      blocks: blocks
        .map(({ type, lead, text }) => ({
          type,
          lead: type === "ADVANTAGE" ? tidy(lead) : "",
          text: tidy(type === "ADVANTAGE" ? text : `${lead} ${text}`),
        }))
        .filter(({ lead, text }) => lead || text),
    }),
  );

const MAX_ROWS = 8;

/** Only names of filled in parameters, so the input must have one. */
export function specificationOutput({ parameters }: SpecificationInput) {
  const units = new Map(parameters.map(({ name, unit }) => [name, unit]));
  return z.object({ names: z.array(z.enum([...units.keys()])) }).transform(
    ({ names }): Extract<DescriptionVersion, { rows: unknown }> => ({
      command: "specification",
      rows: [...new Set(names)]
        .slice(0, MAX_ROWS)
        .map((name) => ({ name, unit: units.get(name) ?? null })),
    }),
  );
}

// ---------- HTML ----------

const escapeHtml = (text: string): string =>
  text.replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;");

/** The text of the section as it is saved. The values of a specification are the ones the draft has now (K3). */
export function sectionHtml(
  version: DescriptionVersion,
  draft: Pick<ProductDraft, "parameters">,
): string {
  if (version.command === "specification") {
    const values = filledParameters(draft);
    return (
      SPECIFICATION_START +
      version.rows
        .flatMap(({ name, unit }) => {
          const value = values.get(name);
          if (!value) return [];
          const text = [value.join(", "), unit].filter(Boolean).join(" ");
          return `<p>${escapeHtml(name)}: <strong>${escapeHtml(text)}</strong></p>`;
        })
        .join("")
    );
  }
  const heading = version.heading
    ? `<h2>${escapeHtml(version.heading)}</h2>`
    : "";
  // The call to action closing a sales text is bold (user, 2026-12-17): its last paragraph, when there is one apart
  // from the main one.
  const boldClosing =
    (version.command === "sales" || version.boldClosing === true) &&
    version.blocks.length > 1 &&
    version.blocks.at(-1)?.type === "PARAGRAPH";
  return (
    heading +
    version.blocks
      .map(({ type, lead, text }, index) => {
        if (type === "PARAGRAPH")
          return boldClosing && index === version.blocks.length - 1
            ? `<p><strong>${escapeHtml(text)}</strong></p>`
            : `<p>${escapeHtml(text)}</p>`;
        const bold = lead && `<strong>${escapeHtml(lead)}</strong>`;
        const parts = [bold, escapeHtml(text)].filter(Boolean);
        return `<p>${CHECKMARK} ${parts.join(" ")}</p>`;
      })
      .join("")
  );
}

/** A text without tags. Every paragraph, heading and list item is a line of its own. */
export const plainTextOf = (html: string): string =>
  html
    .replace(/<\/(?:p|li|h[1-6]|ul|ol)>|<br\s*\/?>/gi, "\n")
    .replace(/<[^>]*>/g, "")
    .replace(/&nbsp;|[ ﻿]/g, " ")
    .replaceAll("&lt;", "<")
    .replaceAll("&gt;", ">")
    .replaceAll("&quot;", '"')
    .replaceAll("&#39;", "'")
    .replaceAll("&amp;", "&")
    .split("\n")
    .map((line) => line.replace(/\s+/g, " ").trim())
    .filter(Boolean)
    .join("\n");

/** The text to correct, for the model: the bold name of an advantage is between `**`, so it can tell where it ends. */
export const rewriteTextOf = (html: string): string =>
  plainTextOf(html.replace(/<(strong|b)>([\s\S]*?)<\/\1>/gi, "**$2**"));

/** The editor may write the same text with other tags. */
export const sameText = (a: string, b: string): boolean =>
  plainTextOf(a) === plainTextOf(b);

/** The HTML of the only text of a section. Null: a layout without text, or a section nobody writes. */
export function textContentOf(section: DraftSection): string | null {
  if (sectionText(section) === "no_text") return null;
  const index = section.row.elementsTypes.indexOf("text");
  return section.row.elements[index]?.content ?? "";
}

/** "Popraw obecny tekst" (K6): AI could lose a variable. */
export const canRewrite = (section: DraftSection): boolean =>
  sectionText(section) === "written" &&
  !/[{}]/.test(textContentOf(section) ?? "");

// ---------- Data of the shoe ----------

/** Values as texts, by name, required parameters first. Without empty ones and those the code fills in itself. */
function filledParameters({
  parameters,
}: Pick<ProductDraft, "parameters">): Map<string, string[]> {
  return new Map(
    [
      ...Object.entries(parameters.required),
      ...Object.entries(parameters.optional),
    ].flatMap(([name, value]) =>
      !hasValue(value) || allegroParametersToSkip.includes(name)
        ? []
        : [
            [
              name,
              [value].flat().map((item) =>
                typeof item === "boolean"
                  ? item
                    ? "tak"
                    : "nie"
                  : // Polish texts have a decimal comma.
                    String(item).replace(/^(\d+)\.(\d+)$/, "$1,$2"),
              ),
            ] as const,
          ],
    ),
  );
}

type DraftData = Pick<
  ProductDraft,
  "parameters" | "features" | "manufacturerCode"
>;

/**
 * The parameters for the prompt, one entry for each value. `definitions` give the units; without them there are none.
 * A value that is the code of the producer stays out (K17).
 */
export function parameterFacts(
  draft: DraftData,
  definitions: AllegroProductParameter[] | null,
): DescriptionFact[] {
  const units = new Map(definitions?.map(({ name, unit }) => [name, unit]));
  const code = draft.manufacturerCode.trim().toLowerCase();
  return [...filledParameters(draft)].flatMap(([name, values]) =>
    values
      .filter((value) => value.trim().toLowerCase() !== code)
      .map((value) => ({ name, value, unit: units.get(name) ?? null })),
  );
}

export const featureFacts = ({
  features,
}: Pick<ProductDraft, "features">): DescriptionFact[] =>
  features.map((value) => ({ name: "Cechy", value, unit: null }));

// ---------- What cannot be used ----------

const MAX_TEXT_LENGTH = 3000;
const MIN_ADVANTAGES = 3;
const ADDRESS =
  /https?:|www\.|\S@\S|[\p{L}\d-]\.(?:pl|com|eu|net|org|info|shop|store)(?!\p{L})/iu;

/** The reason to reject an answer (spec §5), or null. What needs a person's look is in `descriptionWarnings`. */
export function refuseText(version: TextVersion): string | null {
  const html = sectionHtml(version, {
    parameters: { required: {}, optional: {} },
  });
  const text = plainTextOf(html);
  if (version.blocks.length === 0) return "Brak tekstu.";
  if (/[{}]/.test(text)) return "Tekst zawiera klamry.";
  if (ADDRESS.test(text)) return "Tekst zawiera adres strony albo e-mail.";
  if (text.length > MAX_TEXT_LENGTH) return "Tekst jest za długi.";
  if (
    version.command === "sales" &&
    !parseProductDescription([
      { elementsTypes: ["text"], elements: [{ content: html }] },
    ]).salesDescription
  )
    return "Sklep nie rozpozna opisu sprzedażowego.";
  if (
    version.command === "advantages" &&
    (version.blocks.length < MIN_ADVANTAGES ||
      version.blocks.some(({ type }) => type !== "ADVANTAGE"))
  )
    return "Za mało zalet albo zwykły akapit między nimi.";
  return null;
}

// ---------- Warnings ----------

export type DescriptionWarning = {
  /** As it is in the text. */
  word: string;
  reason: string;
};

/** Stems of features that have to come from the data. The forms in one row mean the same. */
const FEATURES = [
  "skór",
  "zamsz",
  "nubuk",
  "wełn",
  "futr|futerk",
  "membran",
  "wodoodporn",
  "nieprzemak",
  "ociepl",
  "kożus|kożuch",
  "anty-?pośl",
  "polsk",
  "zdrowotn",
  "ortoped",
  "certyfik",
].map((stem) => {
  // "niewodoodporne" neither says that the shoe is waterproof nor covers a text that does.
  const said = `(?<!nie\\s?)(?:${stem})`;
  return {
    covers: new RegExp(said, "i"),
    word: new RegExp(`\\p{L}*${said}\\p{L}*`, "iu"),
  };
});

/** Only finds the word to show. Whether the text is wrong is said by `callsFakeLeatherReal`. */
const REAL_LEATHER =
  /\p{L}*sk[óo]rzan\p{L}*|sk[óo]r\p{L}*\s+(?:naturaln|prawdziw)\p{L}*|(?:naturaln|prawdziw)\p{L}*\s+sk[óo]r\p{L}*/iu;

const NO_SOURCE = "Nie ma tego w parametrach ani cechach.";

const numbersOf = (text: string): { word: string; value: number }[] =>
  (text.match(/\d+(?:[.,]\d+)?/g) ?? []).map((word) => ({
    word,
    value: Number(word.replace(",", ".")),
  }));

/** `wishesOf` cuts at commas and dots, also at the one of "6,5". */
const askedIn = (request: string): string =>
  wishesOf(request.replace(/(\d)[.,](?=\d)/g, "$1·")).replaceAll("·", ",");

/** Rows of a specification are the data itself, also "Ocieplenie: brak". A row ends with its value or its unit. */
function withoutDataRows(
  text: string,
  draft: Pick<ProductDraft, "parameters">,
): string {
  const rows = [...filledParameters(draft)].map(
    ([name, values]) => `${name}: ${values.join(", ")}`,
  );
  const isRow = (line: string) =>
    rows.some(
      (row) =>
        line === row ||
        (line.startsWith(`${row} `) && !line.includes(" ", row.length + 1)),
    );
  return text
    .split("\n")
    .filter((line) => !isRow(line))
    .join("\n");
}

/**
 * What a person should check before accepting, from the data the draft has now (K5). `requests`: the own instruction and
 * every correction of the saved versions. `currentText`: the text a "rewrite" started from, else null.
 */
export function descriptionWarnings(
  html: string,
  {
    draft,
    requests,
    currentText,
  }: {
    draft: DraftData & Pick<ProductDraft, "brand" | "colors">;
    requests: string[];
    currentText: string | null;
  },
): DescriptionWarning[] {
  const text = withoutDataRows(plainTextOf(html), draft);
  const facts = [...parameterFacts(draft, null), ...featureFacts(draft)];
  // "Ocieplenie: brak" is not a warm shoe.
  const sources = [
    ...facts
      .filter(({ value }) => !NEGATIVE.test(value.trim()))
      .flatMap(({ name, value }) => [name, value]),
    ...requests.map(askedIn),
    plainTextOf(currentText ?? ""),
    draft.brand,
  ].join("\n");

  const found: DescriptionWarning[] = FEATURES.flatMap(({ covers, word }) => {
    const said = word.exec(text)?.[0];
    return said && !covers.test(sources)
      ? [{ word: said, reason: NO_SOURCE }]
      : [];
  });
  const values = facts.map(({ value }) => value);
  if (
    callsFakeLeatherReal(text, values) &&
    !callsFakeLeatherReal(requests.map(askedIn).join("\n"), values)
  )
    found.push({
      word: REAL_LEATHER.exec(text)?.[0] ?? "skóra",
      reason: "W parametrach jest tylko skóra ekologiczna.",
    });
  const known = new Set(numbersOf(sources).map(({ value }) => value));
  for (const { word, value } of numbersOf(text))
    if (!known.has(value)) found.push({ word, reason: NO_SOURCE });
  const color = findOtherColorName(text, { color: "" }, draft.colors);
  if (color)
    found.push({
      word:
        text
          .match(/\p{L}+/gu)
          ?.find((word) =>
            findOtherColorName(word, { color: "" }, draft.colors),
          ) ?? color,
      reason: "Opis jest wspólny dla wszystkich kolorów.",
    });
  return found.filter(
    ({ word }, index) =>
      found.findIndex((other) => other.word === word) === index,
  );
}
