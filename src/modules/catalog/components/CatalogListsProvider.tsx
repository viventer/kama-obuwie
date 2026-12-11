"use client";

import { createContext, type ReactNode, useContext } from "react";
import type {
  AllegroShoeColors,
  CategoryWithId,
  SizingTableWithId,
} from "../schemas";

type CatalogLists = {
  categories?: CategoryWithId[];
  sizingTables?: SizingTableWithId[];
  /** `null` when Allegro did not answer. */
  shoeColors?: AllegroShoeColors | null;
};

const CatalogListsContext = createContext<CatalogLists>({});

/** Hands the lists the page read on the server to the selectors inside its forms. */
export function CatalogListsProvider({
  children,
  ...lists
}: CatalogLists & { children: ReactNode }) {
  return (
    <CatalogListsContext.Provider value={lists}>
      {children}
    </CatalogListsContext.Provider>
  );
}

export function useCatalogList<K extends keyof CatalogLists>(
  name: K,
): Exclude<CatalogLists[K], undefined> {
  const list = useContext(CatalogListsContext)[name];
  if (list === undefined) {
    throw new Error(`CatalogListsProvider has no "${name}".`);
  }
  return list as Exclude<CatalogLists[K], undefined>;
}
