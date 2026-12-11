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
  shoeColors?: AllegroShoeColors;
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
): NonNullable<CatalogLists[K]> {
  const list = useContext(CatalogListsContext)[name];
  if (!list) throw new Error(`CatalogListsProvider has no "${name}".`);
  return list;
}
