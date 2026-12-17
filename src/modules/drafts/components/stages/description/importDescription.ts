import type { Description } from "@/modules/catalog/schemas";
import {
  SPECIFICATION_START,
  sectionsOf,
  sectionText,
} from "@/modules/drafts/description";
import { type DraftSection, SECTION_LAYOUTS } from "@/modules/drafts/schemas";
import { elementsOf, rowOf } from "./sections";
import { isOnlySpecification, specificationRows } from "./specification";

type Element = ReturnType<typeof elementsOf>[number];

const textOf = (section: DraftSection): string =>
  section.row.elements
    .filter((_, index) => section.row.elementsTypes[index] === "text")
    .map(({ content }) => content ?? "")
    .join("");

const hasText = (element: Element): boolean =>
  Boolean(element.element.content?.replace(/<[^>]*>|&nbsp;|\s/g, ""));

/** A published description may hold rows the card does not take, e.g. two texts side by side. */
function allowedRows(elements: Element[]): Element[][] {
  const rows: Element[][] = [];
  for (let index = 0; index < elements.length; index++) {
    const pair = elements.slice(index, index + 2);
    const layout = pair.map(({ type }) => type).join(".");
    if (
      pair.length === 2 &&
      (SECTION_LAYOUTS as readonly string[]).includes(layout)
    ) {
      rows.push(pair);
      index++;
    } else rows.push([elements[index]]);
  }
  return rows;
}

/**
 * The description of another model in place of this one (spec §2): its texts, layout and photo numbers. The title, the
 * specification and the size guide stay the current model's. A text that only is a specification is replaced by the
 * current one. A specification mixed with other sentences comes whole, marked for a warning: nothing is cut out of a
 * text.
 */
export function importDescription({
  rows,
  current,
  source,
  parameterNames,
  newId,
}: {
  rows: Description;
  current: DraftSection[];
  /** Brand and code of the other model. */
  source: string;
  parameterNames: string[];
  newId: () => string;
}): DraftSection[] {
  const isSpecification = (section: DraftSection) =>
    section.kind === "text" &&
    (section.promptId === "specification" ||
      isOnlySpecification(textOf(section), parameterNames));
  const isMixed = (content: string) =>
    !isOnlySpecification(content, parameterNames) &&
    specificationRows(content, parameterNames).length > 0;

  const imported = sectionsOf(rows, newId);
  const own = current.find(
    (section) =>
      isSpecification(section) &&
      !section.foreignSpecificationOf &&
      sectionText(section) === "written",
  );
  const comesMixed = imported.some(
    (section) =>
      section.kind === "text" &&
      elementsOf(section.row).some(({ element }) =>
        isMixed(element.content ?? ""),
      ),
  );
  // An unfilled specification next to the one in a mixed text would make two.
  let specification = own
    ? textOf(own)
    : comesMixed
      ? null
      : SPECIFICATION_START;

  const size = current.find((section) => section.kind === "size");
  let hasSize = false;
  const result: DraftSection[] = [];
  const addSize = () => {
    if (size && !hasSize) result.push(size);
    hasSize = true;
  };

  for (const section of imported) {
    if (section.kind === "title") {
      result.push(section);
      continue;
    }
    if (section.kind === "size") {
      addSize();
      // Words written next to the guide are not lost.
      for (const element of elementsOf(section.row))
        if (
          element.type === "text" &&
          hasText(element) &&
          !element.element.content?.includes("{rozmiarówka}")
        )
          result.push({
            id: newId(),
            kind: "text",
            row: rowOf([element]),
          });
      continue;
    }

    let taken: Element | undefined;
    const elements = elementsOf(section.row).flatMap((element): Element[] => {
      if (element.type === "image")
        return [
          { type: "image", element: { image: element.element.image ?? "" } },
        ];
      const content = element.element.content ?? "";
      if (!isOnlySpecification(content, parameterNames))
        return [{ type: "text", element: { content } }];
      if (specification === null) return [];
      taken = { type: "text", element: { content: specification } };
      specification = null;
      return [taken];
    });

    for (const row of allowedRows(elements)) {
      const isForeign = row.some(
        (element) =>
          element !== taken &&
          element.type === "text" &&
          isMixed(element.element.content ?? ""),
      );
      result.push({
        id: newId(),
        kind: "text",
        row: rowOf(row),
        ...(taken && row.includes(taken)
          ? { promptId: "specification" as const }
          : {}),
        ...(isForeign ? { foreignSpecificationOf: source } : {}),
      });
    }
  }

  // The other description had no place for a specification.
  if (specification !== null) {
    const first = result.findIndex(({ kind }) => kind === "text");
    const guide = result.findIndex(({ kind }) => kind === "size");
    const at = first !== -1 ? first + 1 : guide !== -1 ? guide : result.length;
    result.splice(
      at,
      0,
      own ?? {
        id: newId(),
        kind: "text",
        promptId: "specification",
        row: {
          elementsTypes: ["image", "text"],
          elements: [{ image: "" }, { content: specification }],
        },
      },
    );
  }
  addSize();

  const title = current.find((section) => section.kind === "title");
  if (title && !result.some(({ kind }) => kind === "title"))
    result.unshift(title);
  return result;
}
