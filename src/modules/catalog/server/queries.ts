import "server-only";

import { type Actor, authorize } from "@/server/auth/permissions";
import { AppError } from "@/server/errors";
import { adminDB } from "@/server/firebase";
import { getDocumentsFromAdminDB } from "@/server/firestore";
import { readDocument } from "@/server/read-document";
import type { LegacyProductWithId } from "../legacy-schemas";
import {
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

/** Legacy products without a sizing table, or whose table no longer exists. */
export async function listLegacyProductsWithoutSizingTable(
  actor: Actor,
): Promise<LegacyProductWithId[]> {
  authorize(actor, "panel.access");
  const [products, tables] = await Promise.all([
    getDocumentsFromAdminDB<LegacyProductWithId>("legacyProducts"),
    getDocumentsFromAdminDB<SizingTableWithId>("sizingTables"),
  ]);
  const tableIds = new Set(tables.map((table) => table.id));
  return products.filter(
    (product) => !product.sizingTableId || !tableIds.has(product.sizingTableId),
  );
}

export type SimilarProduct = {
  title: string;
  /** The texts of the description without HTML, one per element. */
  description: string[];
};

const SIMILAR_LIMIT = 5;
/** With fewer products of the brand, other products of the category fill the list. */
const ENOUGH_OF_BRAND = 3;

/**
 * Examples of our own texts for AI prompts (F0 spec §7.2): the newest offered products of the category and the brand.
 * Only the needed fields are read, so prices, stock and Allegro ids cannot get into a prompt.
 *
 * A product has neither a title nor a date: the title comes from the offer of its first color, and its age is the time
 * Firestore created the document.
 */
export async function findSimilarProducts(
  actor: Actor,
  { categoryId, brand }: { categoryId: string; brand?: string },
): Promise<SimilarProduct[]> {
  authorize(actor, "panel.access");
  const snapshot = await adminDB
    .collection("products")
    .where("categoryId", "==", categoryId)
    .select("brand", "description", "offersIds")
    .get();
  const products = snapshot.docs
    .map((doc) => {
      const data = doc.data() as Partial<ProductWithId>;
      return {
        brand: brandKey(data.brand),
        offerId: Object.values(data.offersIds ?? {})[0],
        description: descriptionTexts(data.description),
        createdAt: doc.createTime.toMillis(),
      };
    })
    .filter((product) => product.offerId)
    .sort((a, b) => b.createdAt - a.createdAt);

  const wanted = brandKey(brand);
  const ofBrand = products.filter((p) => wanted && p.brand === wanted);
  const others = products.filter((p) => !ofBrand.includes(p));
  const chosen = (
    ofBrand.length >= ENOUGH_OF_BRAND ? ofBrand : [...ofBrand, ...others]
  ).slice(0, SIMILAR_LIMIT);
  if (chosen.length === 0) return [];

  const offers = await adminDB.getAll(
    ...chosen.map(({ offerId }) => adminDB.collection("offers").doc(offerId)),
    { fieldMask: ["title"] },
  );
  return chosen.flatMap(({ description }, index) => {
    const title: unknown = offers[index].data()?.title;
    return typeof title === "string" ? [{ title, description }] : [];
  });
}

const brandKey = (brand: string | undefined) =>
  brand?.trim().toLocaleLowerCase("pl") ?? "";

function descriptionTexts(description: ProductWithId["description"]): string[] {
  return (description ?? [])
    .flatMap((row) => row.elements)
    .map((element) =>
      (element.content ?? "")
        .replace(/<[^>]+>/g, " ")
        .replace(/&nbsp;|\s+/g, " ")
        .trim(),
    )
    .filter(Boolean);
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
