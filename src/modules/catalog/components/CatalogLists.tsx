import type { ReactNode } from "react";
import type { Actor } from "@/server/auth/permissions";
import { logError } from "@/server/errors";
import {
  getShoeColors,
  listCategories,
  listSizingTables,
} from "../server/queries";
import { CatalogListsProvider } from "./CatalogListsProvider";

/**
 * Reads the lists the selectors of a form need and hands them down. Put it inside `<Suspense>`: the shoe colors come
 * from Allegro and take a moment.
 */
export default async function CatalogLists({
  actor,
  need,
  children,
}: {
  actor: Actor;
  need: ("categories" | "sizingTables" | "shoeColors")[];
  children: ReactNode;
}) {
  const [categories, sizingTables, shoeColors] = await Promise.all([
    need.includes("categories") ? listCategories(actor) : undefined,
    need.includes("sizingTables") ? listSizingTables(actor) : undefined,
    need.includes("shoeColors")
      ? getShoeColors(actor).catch((error) => {
          logError("catalog.getShoeColors", error);
          return null;
        })
      : undefined,
  ]);
  return (
    <CatalogListsProvider
      categories={categories}
      sizingTables={sizingTables}
      shoeColors={shoeColors}
    >
      {children}
    </CatalogListsProvider>
  );
}
