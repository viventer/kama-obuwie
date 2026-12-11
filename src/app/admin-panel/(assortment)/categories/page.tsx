import CategoriesDataTable from "@/components/adminPanel/assortment/categories/CategoriesDataTable";
import SubpageHeading from "@/components/adminPanel/global/SubpageHeading";
import { getDocumentsFromAdminDB } from "@/firebase/getters";
import {
  CategoryWithAllegroCategoryName,
  CategoryWithId,
} from "@/firebase/schemas/productsSchemas";
import { requirePageUser } from "@/server/auth/guards";
import { getAllegroCategoryById } from "@/server-actions/allegro/categories";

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
