import SubpageHeading from "@/components/admin/SubpageHeading";
import CategoriesDataTable from "@/modules/catalog/components/categories/CategoriesDataTable";
import {
  CategoryWithAllegroCategoryName,
  CategoryWithId,
} from "@/modules/catalog/schemas";
import { getAllegroCategoryById } from "@/modules/catalog/server/allegroCategories";
import { requirePageUser } from "@/server/auth/guards";
import { getDocumentsFromAdminDB } from "@/server/firestore";

export default async function CategoriesPage() {
  await requirePageUser();

  const categories =
    await getDocumentsFromAdminDB<CategoryWithId>("categories");

  let categoriesWithAllegroCategoryName:
    | CategoryWithAllegroCategoryName[]
    | null = null;
  if (categories !== null && categories.length) {
    const promises = categories.map(async (category) => {
      const allegroCategoryName = await getAllegroCategoryById(
        category.allegroCategoryId,
      );
      return {
        ...category,
        allegroCategoryName: allegroCategoryName || "błędne ID",
      };
    });

    categoriesWithAllegroCategoryName = await Promise.all(promises);
  }

  return (
    <>
      <SubpageHeading text="Kategorie produktów" />

      <CategoriesDataTable data={categoriesWithAllegroCategoryName} />
    </>
  );
}
