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

type NamedCategory = { name: string; parentId: string | null };
/** Names do not change while the process lives. A failed request is not kept. */
const namedCategories = new Map<string, Promise<NamedCategory>>();

function getNamedCategory(categoryId: string): Promise<NamedCategory> {
  const known = namedCategories.get(categoryId);
  if (known) return known;
  const request = allegroRequest<{
    name: string;
    parent?: { id: string } | null;
  }>({
    path: `/sale/categories/${encodeURIComponent(categoryId)}`,
    errorMessage: ERROR,
    timeoutMs: 10_000,
  }).then(({ name, parent }) => ({ name, parentId: parent?.id ?? null }));
  namedCategories.set(categoryId, request);
  request.catch(() => namedCategories.delete(categoryId));
  return request;
}

/**
 * The name with the name of the parent: "Damskie › Sandały". The id when Allegro does not answer: a missing name must not
 * stop the caller. No session check: the caller authorizes.
 */
export async function getAllegroCategoryPath(
  categoryId: string,
): Promise<string> {
  try {
    const { name, parentId } = await getNamedCategory(categoryId);
    if (!parentId) return name;
    return `${(await getNamedCategory(parentId)).name} › ${name}`;
  } catch {
    return categoryId;
  }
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
