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
  CategorySeasonsSchema,
  CategoryUpdateDataSchema,
  isShoeRootCategory,
  type Product,
  ProductPartialSchema,
  SEASONS,
  type Season,
  type SizingTable,
  SizingTableSchema,
  SizingTableUpdateDataSchema,
} from "../schemas";
import { findSizingTableProblems } from "../sizingTables";

import {
  createAllegroSizingTable,
  findAllegroSizingTable,
  updateAllegroSizingTable,
} from "./allegroSizingTables";

export { getAllegroSizingTable } from "./allegroSizingTables";
export { archiveFiles, deleteUnusedPhotos } from "./files";
export {
  deleteUnpublishedProduct,
  putOffersInShop,
  putProductColors,
  removeProductColors,
  saveUnpublishedProduct,
} from "./publication";
export { generateUniqueSKU } from "./skuInternal";

/** For callers other than the actions, e.g. the offer sync: `createAction` has already parsed what it passes. */
function assertValid(schema: z.ZodType, data: unknown, what: string): void {
  if (!schema.safeParse(data).success) {
    throw new AppError("INVALID", `Nieprawidłowe dane: ${what}.`);
  }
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

/**
 * Saves the seasons of many categories at once: all or none. Refuses a category that is not of shoes, because only
 * shoes go to bundles. The other categories keep theirs.
 */
export async function saveCategorySeasons(
  actor: Actor,
  seasonsById: Record<string, Season[]>,
): Promise<void> {
  authorize(actor, "panel.access");
  assertValid(CategorySeasonsSchema, seasonsById, "sezony kategorii");

  const changes = Object.entries(seasonsById);
  if (changes.length === 0) return;
  const refs = changes.map(([id]) => adminDB.collection("categories").doc(id));
  await adminDB.runTransaction(async (transaction) => {
    const categories = await transaction.getAll(...refs);
    for (const category of categories) {
      if (!category.exists)
        throw new AppError("NOT_FOUND", "Kategoria nie istnieje.");
      if (!isShoeRootCategory(category.data()?.rootCategory))
        throw new AppError(
          "INVALID",
          "Sezony można ustawić tylko kategoriom obuwia.",
        );
    }
    changes.forEach(([, seasons], index) => {
      transaction.update(refs[index], {
        // Each once, in the order of the year.
        seasons: SEASONS.filter((season) => seasons.includes(season)),
      });
    });
  });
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

const toAllegroTable = ({ name, insoleLengths }: SizingTable) => ({
  name,
  headers: [{ name: "długość wkładki (cm)" }, { name: "rozmiar EU" }],
  values: insoleLengths.map(({ size, insoleLength }) => ({
    cells: [insoleLength.toString(), size.toString()],
  })),
});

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

  const allegroTable = toAllegroTable(data);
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

/**
 * Saves a whole table under an id the browser made, then creates or updates its twin in Allegro. One call, safe to
 * repeat until Allegro takes the table: it is written under the same id, and a twin that Allegro already has is
 * adopted instead of created again. A refusal of Allegro keeps the table and comes back as a warning.
 */
export async function putSizingTable(
  actor: Actor,
  id: string,
  table: SizingTable,
): Promise<{ warnings: string[] }> {
  authorize(actor, "panel.access");
  assertValid(SizingTableSchema, table, "tabela rozmiarów");

  const tables = adminDB.collection("sizingTables");
  const all = (await tables.get()).docs;
  const stored = all.find((doc) => doc.id === id)?.data() as
    | SizingTable
    | undefined;
  const isNewName = stored?.name !== table.name;
  const [problem] = findSizingTableProblems(table, {
    otherNames: isNewName
      ? all.filter((doc) => doc.id !== id).map((doc) => String(doc.data().name))
      : [],
    keptSizes: stored?.insoleLengths.map(({ size }) => size),
  });
  if (problem) throw new AppError("INVALID", problem);

  const { name, insoleLengths, sizingAccuracy } = table;
  await tables
    .doc(id)
    .set({ name, insoleLengths, sizingAccuracy }, { merge: true });

  const allegroTable = toAllegroTable(table);
  try {
    if (stored?.allegroId) {
      await updateAllegroSizingTable(stored.allegroId, {
        id: stored.allegroId,
        ...allegroTable,
      });
    } else {
      const allegroId =
        (await findAllegroSizingTable(allegroTable)) ??
        (await createAllegroSizingTable(allegroTable));
      await tables.doc(id).update({ allegroId });
    }
  } catch (error) {
    logError("catalog.putSizingTable.allegro", error, id);
    const reason =
      error instanceof AppError ? `: ${error.message.replace(/\.$/, "")}` : "";
    return {
      warnings: [
        `Allegro nie przyjęło tabeli${reason}. Tabela jest zapisana w panelu. Popraw dane i spróbuj ponownie.`,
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
