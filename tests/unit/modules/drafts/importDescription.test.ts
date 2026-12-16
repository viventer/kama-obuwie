import { describe, expect, it } from "vitest";
import type { DescriptionRow } from "@/modules/catalog/schemas";
import { importDescription } from "@/modules/drafts/components/stages/description/importDescription";
import {
  initialDescription,
  SPECIFICATION_START,
} from "@/modules/drafts/description";
import type { DraftSection } from "@/modules/drafts/schemas";

const OWN =
  "<h2>Dane produktu</h2><p>Kolor: <strong>{kolor}</strong></p><p>Materiał: <strong>skóra</strong></p>";
const FOREIGN =
  "<h2>Dane produktu</h2><p>Rozmiar: <strong>{rozmiar}</strong></p><p>Materiał: <strong>tkanina</strong></p>";
const MIXED =
  "<p>Lekkie i wygodne.</p><p>Materiał: <strong>tkanina</strong></p>";

const row = (...elements: Array<{ image?: string; content?: string }>) =>
  ({
    elementsTypes: elements.map((one) =>
      one.image === undefined ? "text" : "image",
    ),
    elements,
  }) as DescriptionRow;

const current = (specification: string): DraftSection[] => {
  let id = 0;
  return initialDescription(() => `own-${id++}`).map((section) =>
    section.promptId === "specification"
      ? { ...section, row: row({ image: "" }, { content: specification }) }
      : section,
  );
};

const run = (rows: DescriptionRow[], specification = OWN) => {
  let id = 0;
  return importDescription({
    rows,
    current: current(specification),
    source: "Torven TR-61",
    parameterNames: ["Zapięcie"],
    newId: () => `new-${id++}`,
  });
};

const contents = (sections: DraftSection[]) =>
  sections.map(({ row }) =>
    row.elements.map(({ content, image }) => content ?? image),
  );

describe("import of a description", () => {
  it("takes texts, layout and photo numbers, but not the specification or the size guide", () => {
    const result = run([
      row({ content: "<h1>{tytuł oferty}</h1>" }),
      row({ content: "<p>Sprzedaż: wygodne na co dzień.</p>" }, { image: "2" }),
      row({ image: "3" }, { content: FOREIGN }),
      row({ image: "rozmiarówka" }, { content: "{rozmiarówka}" }),
    ]);

    expect(contents(result)).toEqual([
      ["<h1>{tytuł oferty}</h1>"],
      ["<p>Sprzedaż: wygodne na co dzień.</p>", "2"],
      ["3", OWN],
      ["rozmiarówka", "{rozmiarówka}"],
    ]);
    expect(result.at(-1)?.id).toBe("own-4");
    expect(result.some((s) => s.foreignSpecificationOf)).toBe(false);
  });

  it("keeps a mixed text whole, marks it and adds no empty specification", () => {
    const result = run(
      [row({ image: "1" }, { content: MIXED })],
      SPECIFICATION_START,
    );

    expect(result.map((s) => s.foreignSpecificationOf)).toEqual([
      undefined,
      "Torven TR-61",
      undefined,
    ]);
    expect(contents(result)[1]).toEqual(["1", MIXED]);
    expect(contents(result).flat()).not.toContain(SPECIFICATION_START);
  });

  it("keeps the own specification when the other description has none, and splits two texts side by side", () => {
    const result = run([row({ content: "<p>A</p>" }, { content: "<p>B</p>" })]);

    expect(contents(result)).toEqual([
      ["<h1>{tytuł oferty}</h1>"],
      ["<p>A</p>"],
      ["", OWN],
      ["<p>B</p>"],
      ["rozmiarówka", "{rozmiarówka}"],
    ]);
  });
});
