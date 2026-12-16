import "server-only";

import { allegroRequest } from "@/integrations/allegro/client";
import { AppError } from "@/server/errors";
import { type AllegroSizingTable, AllegroSizingTableSchema } from "../schemas";

// No access check here: the calling service or route authorizes.

const PATH = "/sale/size-tables";
const SHOES_TEMPLATE_NAME = "Obuwie - wkładka";

export async function getAllegroSizingTable(
  id: string,
): Promise<AllegroSizingTable> {
  if (!id.trim()) throw new AppError("INVALID", "Brak id tabeli rozmiarów.");
  return AllegroSizingTableSchema.parse(
    await allegroRequest({
      path: `${PATH}/${id}`,
      errorMessage: "Błąd podczas pobierania tabeli rozmiarów z Allegro",
    }),
  );
}

type NewAllegroSizingTable = Omit<AllegroSizingTable, "template">;

const rowsKey = (values: AllegroSizingTable["values"]) =>
  values
    .map(({ cells }) => cells.join("|"))
    .sort()
    .join(";");

/** The id of a table Allegro already has with this name and these rows, e.g. one whose answer got lost. */
export async function findAllegroSizingTable(
  table: NewAllegroSizingTable,
): Promise<string | null> {
  const { tables } = await allegroRequest<{
    tables: (Pick<AllegroSizingTable, "name" | "values"> & { id: string })[];
  }>({
    path: PATH,
    errorMessage: "Błąd podczas pobierania tabel rozmiarów z Allegro",
  });
  const twin = tables.find(
    ({ name, values }) =>
      name === table.name && rowsKey(values) === rowsKey(table.values),
  );
  return twin?.id ?? null;
}

export async function createAllegroSizingTable(
  table: NewAllegroSizingTable,
): Promise<string> {
  AllegroSizingTableSchema.partial().parse(table);
  const errorMessage = "Błąd podczas tworzenia tabeli rozmiarów w Allegro";
  const { templates } = await allegroRequest<{
    templates: { id: string; name: string }[];
  }>({ path: `${PATH}-templates`, errorMessage });
  const template = templates.find(({ name }) => name === SHOES_TEMPLATE_NAME);
  if (!template) {
    throw new AppError(
      "EXTERNAL",
      "Nie znaleziono szablonu tabeli rozmiarów dla obuwia.",
    );
  }
  const { id } = await allegroRequest<{ id: string }>({
    method: "POST",
    path: PATH,
    body: { ...table, template: { id: template.id } },
    errorMessage,
  });
  return id;
}

export async function updateAllegroSizingTable(
  id: string,
  table: NewAllegroSizingTable,
): Promise<AllegroSizingTable> {
  AllegroSizingTableSchema.partial().parse(table);
  return allegroRequest({
    method: "PUT",
    path: `${PATH}/${id}`,
    body: table,
    errorMessage: "Błąd podczas aktualizacji tabeli rozmiarów w Allegro",
  });
}
