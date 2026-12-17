import SeasonsTable from "@/modules/bundles/components/SeasonsTable";
import {
  isShoeRootCategory,
  SHOE_ROOT_CATEGORIES,
} from "@/modules/catalog/schemas";
import { listCategories } from "@/modules/catalog/server/queries";
import { requirePageUser } from "@/server/auth/guards";

export default async function CategorySeasonsPage() {
  const actor = await requirePageUser();
  const categories = (await listCategories(actor)).filter((category) =>
    isShoeRootCategory(category.rootCategory),
  );

  const groups = SHOE_ROOT_CATEGORIES.map((rootCategory) => ({
    rootCategory,
    categories: categories
      .filter((category) => category.rootCategory === rootCategory)
      .map(({ id, name, seasons }) => ({ id, name, seasons: seasons ?? [] }))
      .sort((a, b) => a.name.localeCompare(b.name, "pl")),
  })).filter((group) => group.categories.length > 0);

  return <SeasonsTable groups={groups} />;
}
