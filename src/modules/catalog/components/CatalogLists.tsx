import type { ReactNode } from "react";
import type { Actor } from "@/server/auth/permissions";
import { listCategories } from "../server/queries";
import { CatalogListsProvider } from "./CatalogListsProvider";

/** Reads the categories the selectors of a form need and hands them down. Put it inside `<Suspense>`. */
export default async function CatalogLists({
  actor,
  children,
}: {
  actor: Actor;
  children: ReactNode;
}) {
  return (
    <CatalogListsProvider categories={await listCategories(actor)}>
      {children}
    </CatalogListsProvider>
  );
}
