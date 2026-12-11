import "server-only";

import type { z } from "zod";
import { type Actor, authorize } from "@/server/auth/permissions";
import { AppError, logError } from "@/server/errors";
import { adminDB } from "@/server/firebase";
import { invalidateSearchIndex } from "@/server/storefront-cache";
import { type LegacyProduct, LegacyProductSchema } from "../legacy-schemas";
import {
  type Category,
  CategorySchema,
  CategoryUpdateDataSchema,
  type Product,
  ProductPartialSchema,
  type SizingTable,
  SizingTableSchema,
  SizingTableUpdateDataSchema,
} from "../schemas";

import {
  createAllegroSizingTable,
  updateAllegroSizingTable,
} from "./allegroSizingTables";

export { getAllegroSizingTable } from "./allegroSizingTables";
export { deleteUnusedPhotos } from "./files";
export { generateUniqueSKU } from "./skuInternal";

/** Only checks the shape. Documents are written as they came, so Zod defaults and stripped keys never reach them. */
function assertValid(schema: z.ZodType, data: unknown, what: string): void {
  if (!schema.safeParse(data).success) {
    throw new AppError("INVALID", `Nieprawidłowe dane: ${what}.`);
  }
}

export async function createProduct(
  actor: Actor,
  product: Partial<Product>,
): Promise<string> {
  authorize(actor, "panel.access");
  assertValid(ProductPartialSchema, product, "produkt");

  const ref = adminDB.collection("products").doc();
  await ref.set(product);
  await invalidateSearchIndex();
  return ref.id;
}

export async function updateProduct(
  actor: Actor,
  id: string,
  data: Partial<Product>,
): Promise<void> {
  authorize(actor, "panel.access");
  assertValid(ProductPartialSchema, data, "produkt");

  const ref = adminDB.collection("products").doc(id);
  if (!(await ref.get()).exists) {
    throw new AppError("NOT_FOUND", "Produkt nie istnieje.");
  }
  await ref.update(data);
  await invalidateSearchIndex();
}

/** Products from before the catalog. Only `sizing-tables-fix` writes them. */
export async function updateLegacyProduct(
  actor: Actor,
  id: string,
  data: Partial<LegacyProduct>,
): Promise<void> {
  authorize(actor, "panel.access");
  assertValid(LegacyProductSchema, data, "produkt");

  const ref = adminDB.collection("legacyProducts").doc(id);
  if (!(await ref.get()).exists) {
    throw new AppError("NOT_FOUND", "Produkt nie istnieje.");
  }
  await ref.update(data);
  await invalidateSearchIndex();
}

/** Offers of the product stay (backlog B12, the owner has not decided). */
export async function deleteProduct(actor: Actor, id: string): Promise<void> {
  authorize(actor, "panel.access");

  const ref = adminDB.collection("products").doc(id);
  if (!(await ref.get()).exists) {
    throw new AppError("NOT_FOUND", "Produkt nie istnieje.");
  }
  await ref.delete();
  await invalidateSearchIndex();
}

export async function createCategory(
  actor: Actor,
  category: Category,
): Promise<string> {
  authorize(actor, "panel.access");
  assertValid(CategorySchema, category, "kategoria");

  const ref = adminDB.collection("categories").doc();
  await ref.set(category);
  return ref.id;
}

export async function updateCategory(
  actor: Actor,
  id: string,
  data: Partial<Category>,
): Promise<void> {
  authorize(actor, "panel.access");
  assertValid(CategoryUpdateDataSchema, data, "kategoria");

  const ref = adminDB.collection("categories").doc(id);
  if (!(await ref.get()).exists) {
    throw new AppError("NOT_FOUND", "Kategoria nie istnieje.");
  }
  await ref.update(data);
}

export async function deleteCategory(actor: Actor, id: string): Promise<void> {
  authorize(actor, "panel.access");

  const ref = adminDB.collection("categories").doc(id);
  if (!(await ref.get()).exists) {
    throw new AppError("NOT_FOUND", "Kategoria nie istnieje.");
  }
  const connected = await adminDB
    .collection("products")
    .where("categoryId", "==", id)
    .limit(1)
    .get();
  if (!connected.empty) {
    throw new AppError(
      "CONFLICT",
      "Nie można usunąć kategorii, ponieważ jest podłączona do produktów.",
    );
  }
  await ref.delete();
}

export async function createSizingTable(
  actor: Actor,
  table: SizingTable,
): Promise<string> {
  authorize(actor, "panel.access");
  assertValid(SizingTableSchema, table, "tabela rozmiarów");

  const ref = adminDB.collection("sizingTables").doc();
  await ref.set(table);
  return ref.id;
}

export async function updateSizingTable(
  actor: Actor,
  id: string,
  data: Partial<SizingTable>,
): Promise<void> {
  authorize(actor, "panel.access");
  assertValid(SizingTableUpdateDataSchema, data, "tabela rozmiarów");

  const ref = adminDB.collection("sizingTables").doc(id);
  if (!(await ref.get()).exists) {
    throw new AppError("NOT_FOUND", "Tabela rozmiarów nie istnieje.");
  }
  await ref.update(data);
}

/**
 * Saves the table, then creates or updates its twin in Allegro. The saved table stays when Allegro refuses it: that
 * comes back as a warning.
 */
export async function saveSizingTable(
  actor: Actor,
  id: string,
  data: SizingTable,
): Promise<{ warnings: string[] }> {
  authorize(actor, "panel.access");

  const { allegroId } =
    (await adminDB.collection("sizingTables").doc(id).get()).data() ?? {};
  await updateSizingTable(actor, id, data);

  const { name, insoleLengths } = data;
  const allegroTable = {
    name,
    headers: [{ name: "długość wkładki (cm)" }, { name: "rozmiar EU" }],
    values: insoleLengths.map(({ size, insoleLength }) => ({
      cells: [insoleLength.toString(), size.toString()],
    })),
  };
  try {
    if (allegroId) {
      await updateAllegroSizingTable(allegroId, {
        id: allegroId,
        ...allegroTable,
      });
    } else {
      const newAllegroId = await createAllegroSizingTable(allegroTable);
      await updateSizingTable(actor, id, { allegroId: newAllegroId });
    }
  } catch (error) {
    logError("catalog.saveSizingTable.allegro", error, id);
    return {
      warnings: [
        "Tabela rozmiarów została zapisana, ale Allegro jej nie przyjęło. Zapisz ją ponownie.",
      ],
    };
  }
  return { warnings: [] };
}

export async function deleteSizingTable(
  actor: Actor,
  id: string,
): Promise<void> {
  authorize(actor, "panel.access");

  const ref = adminDB.collection("sizingTables").doc(id);
  if (!(await ref.get()).exists) {
    throw new AppError("NOT_FOUND", "Tabela rozmiarów nie istnieje.");
  }
  const connected = await adminDB
    .collection("products")
    .where("sizingTableId", "==", id)
    .limit(1)
    .get();
  if (!connected.empty) {
    throw new AppError(
      "CONFLICT",
      "Nie można usunąć tabeli rozmiarów, ponieważ jest podłączona do produktów.",
    );
  }
  await ref.delete();
}
