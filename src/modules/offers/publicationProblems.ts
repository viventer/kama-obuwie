import { getColorVariantName } from "@/modules/catalog/colorVariants";
import type { Product, SizingTable } from "@/modules/catalog/schemas";
import { findMissingSaleTerm } from "./action-schemas";
import type { Offer } from "./schemas";

/** Allegro gets "title size": at most 75 characters. The title itself has at least 3 words. */
const MAX_NAME_LENGTH = 75;
const MIN_TITLE_WORDS = 3;

export type PublicationProblem = {
  field:
    | "colors"
    | "photos"
    | "description"
    | "sizingTable"
    | "availability"
    | "title"
    | "saleTerms";
  /** In Polish, ready for the user. Names the color when only one has the problem. */
  message: string;
};

export type PublicationData = {
  product: Pick<Product, "colorVariants" | "editedPhotos" | "description">;
  sizingTable: Pick<SizingTable, "insoleLengths" | "allegroId"> | null;
  /** By color variant name. Sizes outside the sizing table are ignored: they get no offer. */
  availability: Record<string, Offer["availability"]>;
  /** By color variant name. */
  title: Record<string, string>;
  saleTerms: Parameters<typeof findMissingSaleTerm>[0];
};

/**
 * Everything that stops a model from being published, or an empty list. The form and the server use the same function,
 * so it has no server code.
 */
export function findPublicationProblems({
  product,
  sizingTable,
  availability,
  title,
  saleTerms,
}: PublicationData): PublicationProblem[] {
  const problems: PublicationProblem[] = [];
  const add = (field: PublicationProblem["field"], message: string) =>
    problems.push({ field, message });

  const names = (product.colorVariants ?? []).map(getColorVariantName);
  const colors = [...new Set(names)];
  if (colors.length === 0) add("colors", "Model nie ma żadnego koloru.");
  for (const color of colors) {
    if (names.filter((name) => name === color).length > 1) {
      add("colors", `Dwa kolory mają tę samą nazwę: ${color}.`);
    }
  }

  for (const color of colors) {
    const photos = (product.editedPhotos ?? []).filter(
      ({ colorVariantName }) => colorVariantName === color,
    ).length;
    if (photos === 0) {
      add("photos", `Brak zdjęć koloru ${color}.`);
      continue;
    }
    for (const image of findMissingImages(product.description, photos)) {
      add(
        "description",
        image
          ? `Opis używa zdjęcia ${image}, a kolor ${color} ma ich ${photos}.`
          : "W opisie jest miejsce bez wybranego zdjęcia.",
      );
    }
  }

  const sizes = (sizingTable?.insoleLengths ?? []).map(({ size }) => size);
  if (!sizingTable) {
    add("sizingTable", "Brak tabeli rozmiarów.");
  } else if (sizes.length === 0) {
    add("sizingTable", "Tabela rozmiarów jest pusta.");
  }
  if (sizingTable && !sizingTable.allegroId) {
    add(
      "sizingTable",
      "Tabeli rozmiarów nie ma na Allegro. Otwórz ją i zapisz ponownie.",
    );
  }

  let hasStock = false;
  let hasAllNumbers = true;
  for (const color of colors) {
    for (const size of sizes) {
      const value = availability[color]?.[size]?.value ?? "";
      if (!/^\d+$/.test(value)) {
        hasAllNumbers = false;
        add("availability", `Wpisz liczbę par: ${color}, rozmiar ${size}.`);
      } else if (Number(value) > 0) {
        hasStock = true;
      }
    }
  }
  if (sizes.length > 0 && hasAllNumbers && !hasStock) {
    add(
      "availability",
      "Co najmniej jeden rozmiar musi mieć stan większy niż 0.",
    );
  }

  const longestSize = Math.max(0, ...sizes.map((size) => size.length));
  const maxTitleLength = MAX_NAME_LENGTH - longestSize - 1;
  for (const color of colors) {
    const text = title[color] ?? "";
    if (text.length > maxTitleLength) {
      add(
        "title",
        `Tytuł koloru ${color} jest za długi: ${text.length} znaków, z rozmiarem zmieści się ${maxTitleLength}.`,
      );
    }
    if (text.split(/\s+/).filter(Boolean).length < MIN_TITLE_WORDS) {
      add(
        "title",
        `Tytuł koloru ${color} musi mieć co najmniej ${MIN_TITLE_WORDS} słowa.`,
      );
    }
  }

  const missingTerm = findMissingSaleTerm(saleTerms);
  if (missingTerm) add("saleTerms", `${missingTerm}.`);
  return dedupe(problems);
}

/** Photo numbers in the description that a color with this many photos does not have. "" is a place without a photo. */
function findMissingImages(
  description: Product["description"],
  photos: number,
): string[] {
  const used = (description ?? []).flatMap(({ elements, elementsTypes }) =>
    elements
      .filter((_, index) => elementsTypes[index] === "image")
      .map(({ image }) => image ?? ""),
  );
  return [...new Set(used)].filter(
    (image) =>
      image !== "rozmiarówka" &&
      !(/^\d+$/.test(image) && Number(image) >= 1 && Number(image) <= photos),
  );
}

const dedupe = (problems: PublicationProblem[]): PublicationProblem[] => [
  ...new Map(problems.map((problem) => [problem.message, problem])).values(),
];
