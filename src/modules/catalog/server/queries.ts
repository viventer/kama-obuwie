import "server-only";

import { type Actor, authorize } from "@/server/auth/permissions";
import { AppError } from "@/server/errors";
import { getDocumentsFromAdminDB } from "@/server/firestore";
import { readDocument } from "@/server/read-document";
import { allegroParametersToSkip } from "../constants";
import type { LegacyProductWithId } from "../legacy-schemas";
import {
  type AllegroProductParameter,
  type AllegroShoeColors,
  CategorySchema,
  type CategoryWithAllegroCategoryName,
  type CategoryWithId,
  type ProductCreationStage,
  ProductSchema,
  type ProductType,
  type ProductWithId,
  SizingTableSchema,
  type SizingTableWithId,
} from "../schemas";
import {
  getAllegroCategories,
  getAllegroCategoryName,
} from "./allegroCategories";
import { getProductParameters } from "./allegroProducts";

export { getAllegroCategoryPath } from "./allegroCategories";
export { getProductParametersNames } from "./allegroProducts";

export async function getProduct(
  actor: Actor,
  id: string,
): Promise<ProductWithId | null> {
  authorize(actor, "panel.access");
  return readDocument<ProductWithId>("products", id, ProductSchema);
}

export async function requireProduct(
  actor: Actor,
  id: string,
): Promise<ProductWithId> {
  const product = await getProduct(actor, id);
  if (!product) throw new AppError("NOT_FOUND", "Produkt nie istnieje.");
  return product;
}

export async function getSizingTable(
  actor: Actor,
  id: string,
): Promise<SizingTableWithId | null> {
  authorize(actor, "panel.access");
  return readDocument<SizingTableWithId>("sizingTables", id, SizingTableSchema);
}

export async function getCategory(
  actor: Actor,
  id: string,
): Promise<CategoryWithId | null> {
  authorize(actor, "panel.access");
  return readDocument<CategoryWithId>("categories", id, CategorySchema);
}

export type ProductFilter = {
  stages?: ProductCreationStage[];
  type?: ProductType;
  categoryId?: string;
  sizingTableId?: string;
};

export async function listProducts(
  actor: Actor,
  { stages, type, categoryId, sizingTableId }: ProductFilter = {},
): Promise<ProductWithId[]> {
  authorize(actor, "panel.access");
  return getDocumentsFromAdminDB<ProductWithId>("products", (ref) => {
    let query: FirebaseFirestore.Query = ref;
    if (type) query = query.where("productType", "==", type);
    if (sizingTableId) {
      query = query.where("sizingTableId", "==", sizingTableId);
    }
    if (stages?.length) query = query.where("creationStage", "in", stages);
    if (categoryId) query = query.where("categoryId", "==", categoryId);
    return query;
  });
}

export async function listCategories(actor: Actor): Promise<CategoryWithId[]> {
  authorize(actor, "panel.access");
  return getDocumentsFromAdminDB<CategoryWithId>("categories");
}

export async function listSizingTables(
  actor: Actor,
): Promise<SizingTableWithId[]> {
  authorize(actor, "panel.access");
  return getDocumentsFromAdminDB<SizingTableWithId>("sizingTables");
}

export async function listLegacyProducts(
  actor: Actor,
): Promise<LegacyProductWithId[]> {
  authorize(actor, "panel.access");
  return getDocumentsFromAdminDB<LegacyProductWithId>("legacyProducts");
}

/** Legacy products without a sizing table, or whose table no longer exists. */
export async function listLegacyProductsWithoutSizingTable(
  actor: Actor,
): Promise<LegacyProductWithId[]> {
  authorize(actor, "panel.access");
  const [products, tables] = await Promise.all([
    listLegacyProducts(actor),
    getDocumentsFromAdminDB<SizingTableWithId>("sizingTables"),
  ]);
  const tableIds = new Set(tables.map((table) => table.id));
  return products.filter(
    (product) => !product.sizingTableId || !tableIds.has(product.sizingTableId),
  );
}

/** The categories with the name of their Allegro category, as the category list shows them. */
export async function listCategoriesWithAllegroName(
  actor: Actor,
): Promise<CategoryWithAllegroCategoryName[]> {
  const categories = await listCategories(actor);
  return Promise.all(
    categories.map(async (category) => ({
      ...category,
      allegroCategoryName:
        (await getAllegroCategoryName(category.allegroCategoryId)) ||
        "błędne ID",
    })),
  );
}

/** The parameters a person fills in for an Allegro category. */
export async function listAllegroParameters(
  actor: Actor,
  allegroCategoryId: string,
): Promise<AllegroProductParameter[]> {
  authorize(actor, "panel.access");
  return Object.values(await getProductParameters(allegroCategoryId)).filter(
    ({ name }) => !allegroParametersToSkip.includes(name),
  );
}

/** Colors, additional colors and shades the shoe forms offer. They are the same for every shoe category. */
export async function getShoeColors(actor: Actor): Promise<AllegroShoeColors> {
  authorize(actor, "panel.access");

  const [category] = await getAllegroCategories("obuwie męskie");
  if (!category) {
    throw new AppError(
      "EXTERNAL",
      "Nie znaleziono kategorii obuwia w Allegro.",
    );
  }
  const parameters = Object.values(await getProductParameters(category.id));
  const byName = (name: string) => parameters.find((p) => p.name === name);
  const color = byName("Kolor")?.dictionary;
  const additionalColor = byName("Kolor dodatkowy")?.dictionary;
  const shade = byName("Odcień")?.dictionary;
  if (!color || !additionalColor || !shade) {
    throw new AppError("EXTERNAL", "Nie znaleziono parametru koloru.");
  }

  return {
    colors: color.map((option) => option.value),
    additionalColors: additionalColor.map((option) => option.value),
    colorsWithShades: color.map((option) => ({
      color: option.value,
      shades: shade
        .filter((s) => s.dependsOnValueIds.includes(option.id))
        .map((s) => s.value),
    })),
  };
}
