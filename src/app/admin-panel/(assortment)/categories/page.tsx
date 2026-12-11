import SubpageHeading from "@/components/admin/SubpageHeading";
import CategoriesDataTable from "@/modules/catalog/components/categories/CategoriesDataTable";
import { listCategoriesWithAllegroName } from "@/modules/catalog/server/queries";
import { requirePageUser } from "@/server/auth/guards";

export default async function CategoriesPage() {
  const actor = await requirePageUser();

  const categories = await listCategoriesWithAllegroName(actor);

  return (
    <>
      <SubpageHeading text="Kategorie produktów" />

      <CategoriesDataTable data={categories} />
    </>
  );
}
