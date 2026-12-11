import "server-only";

import { z } from "zod";
import { normalizeForSearch } from "@/lib/text";
import { getCategoryDisplayName } from "@/modules/catalog/categories";
import type { LegacyProductWithId } from "@/modules/catalog/legacy-schemas";
import {
  CategoryWithId,
  isShoeRootCategory,
  ParamValueSchema,
  ProductWithId,
} from "@/modules/catalog/schemas";
import { getDocumentsFromAdminDB } from "@/server/firestore";
import { loadCatalogRows } from "../server/catalogRows";
import { getSynonymTagsForText } from "./synonyms";
import { FacetLexicon, SearchDoc } from "./types";

type ParamValue = z.infer<typeof ParamValueSchema>;

const flattenParamValues = (value: ParamValue): string[] => {
  if (Array.isArray(value)) {
    return value.map((v) => String(v).trim()).filter(Boolean);
  }
  if (typeof value === "boolean") {
    return value ? ["Tak"] : ["Nie"];
  }
  const str = String(value).trim();
  return str ? [str] : [];
};

const collectParamsText = (
  parameters: ProductWithId["parameters"] | undefined,
): string[] => {
  if (!parameters) return [];
  const values: string[] = [];
  for (const value of Object.values(parameters.required || {})) {
    values.push(...flattenParamValues(value));
  }
  for (const value of Object.values(parameters.optional || {})) {
    values.push(...flattenParamValues(value));
  }
  return values;
};

export const buildFacetLexicon = (docs: SearchDoc[]): FacetLexicon => {
  const colors = new Map<string, string>();
  const fastenings = new Map<string, string>();
  const materials = new Map<string, string>();
  const categories = new Map<string, string>();
  const features = new Map<string, string>();

  for (const doc of docs) {
    if (doc.filters?.color) {
      colors.set(normalizeForSearch(doc.filters.color), doc.filters.color);
    }
    for (const part of doc.colorText.split(/\s+/).filter(Boolean)) {
      colors.set(normalizeForSearch(part), part);
    }
    for (const f of doc.filters?.fastening || []) {
      fastenings.set(normalizeForSearch(f), f);
    }
    for (const m of doc.filters?.externalMaterial || []) {
      materials.set(normalizeForSearch(m), m);
    }
    if (doc.categoryName) {
      categories.set(normalizeForSearch(doc.categoryName), doc.categoryName);
    }
    for (const feature of doc.features) {
      features.set(normalizeForSearch(feature), feature);
    }
  }

  return { colors, fastenings, materials, categories, features };
};

export const buildSearchDocs = async (): Promise<SearchDoc[]> => {
  const categories =
    await getDocumentsFromAdminDB<CategoryWithId>("categories");

  const shoeCategories = categories.filter((c) =>
    isShoeRootCategory(c.rootCategory),
  );
  const categoryById = new Map(shoeCategories.map((c) => [c.id, c] as const));

  if (shoeCategories.length === 0) {
    return [];
  }

  const { productRows, legacyRows } = await loadCatalogRows(
    shoeCategories.map((c) => c.id),
  );

  const rows = [
    // A product that sits in a shoe category but has another root category of its own is not searched.
    ...productRows.filter(
      ({ listing }) =>
        !listing.rootCategory || isShoeRootCategory(listing.rootCategory),
    ),
    ...legacyRows,
  ];

  const docs: SearchDoc[] = [];
  for (const ctx of rows) {
    const category = ctx.listing.categoryId
      ? categoryById.get(ctx.listing.categoryId)
      : undefined;
    if (!category || !ctx.listing.isActive) continue;

    const features = ctx.features || [];
    const categoryName = category.name;
    const categoryDisplayName = getCategoryDisplayName(category);

    docs.push({
      ...ctx.listing,
      categoryId: category.id,
      rootCategory: category.rootCategory,
      docId: `${ctx.listing.id}-${ctx.listing.colorVariantName}`,
      title: ctx.title,
      categoryName,
      categoryDisplayName,
      colorText: ctx.colorParts.join(" "),
      paramsText: collectParamsText(ctx.parameters),
      features,
      tags: getSynonymTagsForText([
        ctx.title,
        categoryName,
        categoryDisplayName,
        ...features,
      ]),
    });
  }

  return docs;
};
