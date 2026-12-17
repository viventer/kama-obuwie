import type { Description, DescriptionRow } from "@/modules/catalog/schemas";
import type { DraftSection } from "./schemas";

/** The value of an image that shows the fixed picture of the size guide instead of a photo number. */
export const SIZE_GUIDE_IMAGE = "rozmiarówka";

/**
 * The rows of a specification that are there from the start, each variable in a line of its own (spec §2). Allegro gets
 * the values of each color and size. Variables are used only here, because they do not inflect.
 */
export const SPECIFICATION_START =
  "<h2>Dane produktu</h2><p>Rozmiar: <strong>{rozmiar}</strong></p><p>Długość wkładki: <strong>{długość wkładki}</strong></p><p>Kolor: <strong>{kolor}</strong></p>";

const plainText = (html: string | undefined): string =>
  (html ?? "")
    .replace(/<[^>]*>/g, "")
    .replace(/&nbsp;/g, "")
    .replace(/\s+/g, "");

const imageAndText = (image: string, content: string): DescriptionRow => ({
  elementsTypes: ["image", "text"],
  elements: [{ image }, { content }],
});

/** The layout of a new description, in the order of the latest offers (owner, 2026-12-17). `newId` gives an id that fits `DraftIdSchema`. */
export function initialDescription(newId: () => string): DraftSection[] {
  return [
    {
      id: newId(),
      kind: "title",
      row: {
        elementsTypes: ["text"],
        elements: [{ content: "<h1>{tytuł oferty}</h1>" }],
      },
    },
    {
      id: newId(),
      kind: "text",
      promptId: "specification",
      row: imageAndText("", SPECIFICATION_START),
    },
    {
      id: newId(),
      kind: "text",
      promptId: "advantages",
      row: imageAndText("", ""),
    },
    {
      id: newId(),
      kind: "text",
      promptId: "sales",
      row: imageAndText("", ""),
    },
    {
      id: newId(),
      kind: "size",
      row: imageAndText(SIZE_GUIDE_IMAGE, "{rozmiarówka}"),
    },
  ];
}

/**
 * The rows of a published model as sections, unchanged: for a description inherited by a new color and for the import of
 * a description. There can be no size guide or more than one, so whoever lets a person edit them puts exactly one.
 */
export const sectionsOf = (
  rows: Description,
  newId: () => string,
): DraftSection[] =>
  rows.map((row) => ({ id: newId(), kind: kindOf(row), row }));

function kindOf({ elements }: DescriptionRow): DraftSection["kind"] {
  if (elements.some(({ image }) => image === SIZE_GUIDE_IMAGE)) return "size";
  // Only the variable: text written next to it belongs to a person.
  const text = elements.map(({ content }) => plainText(content)).join("");
  const hasImage = elements.some(({ image }) => image !== undefined);
  if (!hasImage && text === plainText("{tytuł oferty}")) return "title";
  return text === plainText("{rozmiarówka}") ? "size" : "text";
}

/**
 * no_text: the layout has no text, or nobody writes it. start: only the rows of `SPECIFICATION_START`, which still wait
 * for the rest.
 */
export function sectionText(
  section: DraftSection,
): "no_text" | "empty" | "start" | "written" {
  const index = section.row.elementsTypes.indexOf("text");
  if (section.kind !== "text" || index === -1) return "no_text";
  const text = plainText(section.row.elements[index]?.content);
  if (!text) return "empty";
  return text === plainText(SPECIFICATION_START) ? "start" : "written";
}

/** The photos chosen in a section: a number as text, or "" where nothing is chosen yet. */
export const sectionImages = ({ row }: DraftSection): string[] =>
  row.elements
    .filter((_, index) => row.elementsTypes[index] === "image")
    .map(({ image }) => image ?? "")
    .filter((image) => image !== SIZE_GUIDE_IMAGE);

/** Photo numbers of the sections that a color with this many photos does not have. */
export const missingPhotoNumbers = (
  sections: DraftSection[],
  photoCount: number,
): string[] => [
  ...new Set(
    sections
      .flatMap(sectionImages)
      .filter(
        (image) =>
          image !== "" &&
          !(/^[1-9]\d*$/.test(image) && Number(image) <= photoCount),
      ),
  ),
];

/** "Sekcja 2": ordinary sections differ only in their text, so they are named by number. */
export function sectionName(
  section: DraftSection,
  sections: DraftSection[],
): string {
  if (section.kind === "title") return "Tytuł oferty";
  if (section.kind === "size") return "Rozmiarówka";
  const index = sections
    .filter(({ kind }) => kind === "text")
    .findIndex(({ id }) => id === section.id);
  return `Sekcja ${index + 1}`;
}
