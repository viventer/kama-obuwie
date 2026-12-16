import type {
  DescriptionElement,
  DescriptionRow,
} from "@/modules/catalog/schemas";
import type { DraftSection, SECTION_LAYOUTS } from "@/modules/drafts/schemas";

export type SectionLayout = (typeof SECTION_LAYOUTS)[number];
type ElementType = DescriptionRow["elementsTypes"][number];
type TypedElement = { type: ElementType; element: DescriptionElement };

const emptyElement = (type: ElementType): DescriptionElement =>
  type === "text" ? { content: "" } : { image: "" };

export const rowOf = (elements: TypedElement[]): DescriptionRow => ({
  elementsTypes: elements.map(({ type }) => type),
  elements: elements.map(
    ({ element }) => element,
  ) as DescriptionRow["elements"],
});

export const elementsOf = ({
  elements,
  elementsTypes,
}: DescriptionRow): TypedElement[] =>
  elements.map((element, index) => ({
    type:
      elementsTypes[index] ?? (element.image === undefined ? "text" : "image"),
    element,
  }));

/** A section a person inserts: a photo and a text of their own. */
export const newSection = (id: string): DraftSection => ({
  id,
  kind: "text",
  row: rowOf([
    { type: "image", element: emptyElement("image") },
    { type: "text", element: emptyElement("text") },
  ]),
});

export const titleSection = (id: string): DraftSection => ({
  id,
  kind: "title",
  row: {
    elementsTypes: ["text"],
    elements: [{ content: "<h1>{tytuł oferty}</h1>" }],
  },
});

/** One place up (-1) or down (1). At an end nothing moves. */
export function moveSection(
  sections: DraftSection[],
  id: string,
  by: -1 | 1,
): DraftSection[] {
  const from = sections.findIndex((section) => section.id === id);
  const to = from + by;
  if (from === -1 || to < 0 || to >= sections.length) return sections;
  const moved = [...sections];
  [moved[from], moved[to]] = [moved[to], moved[from]];
  return moved;
}

export const updateSection = (
  sections: DraftSection[],
  id: string,
  update: (section: DraftSection) => DraftSection,
): DraftSection[] =>
  sections.map((section) => (section.id === id ? update(section) : section));

/** A changed text is the person's own again, so the warning about a foreign specification goes away. */
export function setElement(
  section: DraftSection,
  index: number,
  element: DescriptionElement,
): DraftSection {
  const { foreignSpecificationOf, ...rest } = section;
  return {
    ...rest,
    ...(element.content === undefined && foreignSpecificationOf
      ? { foreignSpecificationOf }
      : {}),
    row: {
      ...section.row,
      elements: section.row.elements.map((other, at) =>
        at === index ? element : other,
      ) as DescriptionRow["elements"],
    },
  };
}

const isFilled = ({ element }: TypedElement): boolean =>
  Boolean(element.image) ||
  Boolean(element.content?.replace(/<[^>]*>|&nbsp;|\s/g, ""));

/**
 * The row in another layout. Photos and texts go to the places of their type. `spare` are the ones an earlier layout had
 * no place for, so choosing it again brings them back.
 */
export function changeLayout(
  row: DescriptionRow,
  layout: SectionLayout,
  spare: TypedElement[] = [],
): { row: DescriptionRow; spare: TypedElement[] } {
  const pool = [...elementsOf(row), ...spare];
  const elements = (layout.split(".") as ElementType[]).map((type) => {
    const index = pool.findIndex((one) => one.type === type);
    return index === -1
      ? { type, element: emptyElement(type) }
      : pool.splice(index, 1)[0];
  });
  return { row: rowOf(elements), spare: pool.filter(isFilled) };
}
