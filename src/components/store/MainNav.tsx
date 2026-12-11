import { CategoryWithId } from "@/modules/catalog/schemas";
import { getDocumentsFromAdminDB } from "@/server/firestore";
import MainNavClient from "./MainNavClient";

export default async function MainNav() {
  const categories =
    await getDocumentsFromAdminDB<CategoryWithId>("categories");
  categories?.sort((a, b) => a.name.localeCompare(b.name));

  const categoriesByRoot =
    categories?.reduce(
      (acc, category) => {
        if (!acc[category.rootCategory]) {
          acc[category.rootCategory] = [];
        }
        acc[category.rootCategory].push(category);
        return acc;
      },
      {} as Record<string, CategoryWithId[]>,
    ) || {};

  return <MainNavClient categoriesByRoot={categoriesByRoot} />;
}
