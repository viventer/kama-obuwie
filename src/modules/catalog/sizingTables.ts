import type { SizingTable } from "./schemas";

/** A European size or a range of two, as the sizing table forms take it. */
export const SIZE_PATTERN = /^(\d{2}|\d{2}-\d{2})$/;

export const sizingTableNameKey = (name: string) =>
  name.trim().toLocaleLowerCase("pl");

interface Known {
  /** The names of the other tables. Empty when the name of a saved table does not change. */
  otherNames: string[];
  /** Sizes the table already has. Old tables hold sizes such as "40.5", which may stay. */
  keptSizes?: string[];
}

/** What keeps a table from being saved, in the order to show it. The dialog and the server use the same list. */
export function findSizingTableProblems(
  { name, insoleLengths }: Pick<SizingTable, "name" | "insoleLengths">,
  { otherNames, keptSizes = [] }: Known,
): string[] {
  const sizes = insoleLengths.map(({ size }) => size);
  const key = sizingTableNameKey(name);
  return [
    key.length < 3 && "Wpisz nazwę, co najmniej 3 znaki.",
    otherNames.some((other) => sizingTableNameKey(other) === key) &&
      "Tabela o tej nazwie już istnieje.",
    !sizes.length && "Dodaj co najmniej jeden rozmiar.",
    sizes.some(
      (size) => !SIZE_PATTERN.test(size) && !keptSizes.includes(size),
    ) && "Rozmiar wpisz jako 42 albo 31-32.",
    new Set(sizes).size < sizes.length && "Ten sam rozmiar jest dwa razy.",
    insoleLengths.some(({ insoleLength }) => !(insoleLength > 0)) &&
      "Wpisz długość wkładki przy każdym rozmiarze.",
  ].filter((problem) => problem !== false);
}
