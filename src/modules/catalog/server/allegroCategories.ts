import "server-only";

import { allegroRequest } from "@/integrations/allegro/client";
import type { RootCategory } from "../schemas";

export type SerializedAllegroCategory = {
  id: string;
  name: string;
  parentId: string | null;
  leaf: boolean;
  children?: SerializedAllegroCategory[];
};

export type AllegroLeafCategory = {
  id: string;
  name: string;
};

type AllegroCategory = {
  id: string;
  leaf: boolean;
  name: string;
  parent: { id: string };
};

const ERROR = "Błąd podczas pobierania kategorii Allegro";

/** Categories under `parentId`, or the top level without it. No session check: the caller authorizes. */
async function fetchCategories(
  parentId?: string,
): Promise<SerializedAllegroCategory[]> {
  const { categories } = await allegroRequest<{
    categories: AllegroCategory[];
  }>({
    path: "/sale/categories",
    query: parentId ? { "parent.id": parentId } : undefined,
    errorMessage: ERROR,
  });
  return categories.map((c) => ({
    id: c.id,
    name: c.name,
    parentId: c.parent?.id || null,
    leaf: c.leaf,
  }));
}

/** Follows the category names from the top level and returns the children of the last one. */
async function fetchChildrenByPath(
  names: string[],
): Promise<SerializedAllegroCategory[]> {
  let level = await fetchCategories();
  for (const name of names) {
    const next = level.find((c) => c.name === name);
    if (!next) return [];
    level = await fetchCategories(next.id);
  }
  return level;
}

async function fetchChildrenOf(
  category: SerializedAllegroCategory | undefined,
): Promise<SerializedAllegroCategory[]> {
  return category ? fetchCategories(category.id) : [];
}

function extractLeafCategories(
  categories: SerializedAllegroCategory[],
  parentName = "",
): AllegroLeafCategory[] {
  return categories.flatMap((cat) => {
    if (cat.leaf) {
      return [
        {
          id: cat.id,
          name: parentName ? `${parentName} ${cat.name}` : cat.name,
        },
      ];
    }
    return cat.children ? extractLeafCategories(cat.children, cat.name) : [];
  });
}

export async function getAllegroCategoryName(
  categoryId: string,
): Promise<string> {
  const category = await allegroRequest<{ name?: string }>({
    path: `/sale/categories/${categoryId}`,
    errorMessage: ERROR,
  });
  return category.name ?? "";
}

const ADULT_GROUP: Partial<Record<RootCategory, string>> = {
  "obuwie męskie": "Męskie",
  "obuwie damskie": "Damskie",
  akcesoria: "Akcesoria",
};

/** The leaf categories of a root category, as the category form offers them. */
export async function getAllegroCategories(
  rootCategory: RootCategory,
): Promise<AllegroLeafCategory[]> {
  let base: SerializedAllegroCategory[] = [];
  if (
    rootCategory === "obuwie dziecięce" ||
    rootCategory === "akcesoria dziecięce"
  ) {
    const kids = await fetchChildrenByPath(["Dziecko", "Obuwie"]);
    const accessories = kids.find((c) => c.name === "Dodatki do obuwia");
    base =
      rootCategory === "akcesoria dziecięce"
        ? await fetchChildrenOf(accessories)
        : kids.filter((c) => c.name !== "Dodatki do obuwia");
  } else {
    const adult = await fetchChildrenByPath([
      "Moda",
      "Odzież, Obuwie, Dodatki",
      "Obuwie",
    ]);
    base = await fetchChildrenOf(
      adult.find((c) => c.name === ADULT_GROUP[rootCategory]),
    );
  }

  const enriched = await Promise.all(
    base.map(async (cat) =>
      cat.leaf ? cat : { ...cat, children: await fetchCategories(cat.id) },
    ),
  );
  return extractLeafCategories(enriched);
}
