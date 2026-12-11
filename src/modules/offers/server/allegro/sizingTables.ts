import "server-only";

import { allegroRequest } from "@/integrations/allegro/client";
import type { AllegroAccount } from "@/integrations/allegro/tokenCache";
import {
  type AllegroSizingTable,
  AllegroSizingTableSchema,
} from "@/modules/catalog/schemas";
import { AppError } from "@/server/errors";

// No access check here: the calling service or route authorizes.

const PATH = "/sale/size-tables";
const SHOES_TEMPLATE_NAME = "Obuwie - wkładka";

export async function getAllegroSizingTables(): Promise<AllegroSizingTable[]> {
  const { tables } = await allegroRequest<{ tables: AllegroSizingTable[] }>({
    path: PATH,
    errorMessage: "Błąd podczas pobierania tabel rozmiarów z Allegro",
  });
  return tables;
}

export async function getAllegroSizingTable(
  id: string,
  account: AllegroAccount = "AL1",
): Promise<AllegroSizingTable> {
  if (!id.trim()) throw new AppError("INVALID", "Brak id tabeli rozmiarów.");
  return AllegroSizingTableSchema.parse(
    await allegroRequest({
      path: `${PATH}/${id}`,
      account,
      errorMessage: "Błąd podczas pobierania tabeli rozmiarów z Allegro",
    }),
  );
}

export async function createAllegroSizingTable(
  table: Omit<AllegroSizingTable, "template">,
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
  table: Omit<AllegroSizingTable, "template">,
): Promise<AllegroSizingTable> {
  AllegroSizingTableSchema.partial().parse(table);
  return allegroRequest({
    method: "PUT",
    path: `${PATH}/${id}`,
    body: table,
    errorMessage: "Błąd podczas aktualizacji tabeli rozmiarów w Allegro",
  });
}
