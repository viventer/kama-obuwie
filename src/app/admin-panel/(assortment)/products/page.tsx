import SubpageHeading from "@/components/admin/SubpageHeading";
import ProductsDataTable from "@/modules/catalog/components/products/ProductsDataTable";
import { CategoryWithId, ProductWithId } from "@/modules/catalog/schemas";
import { requirePageUser } from "@/server/auth/guards";
import { getDocumentsFromAdminDB } from "@/server/firestore";

export const revalidate = 0;

export default async function ProductsPage() {
  await requirePageUser();

  const [products, categories] = await Promise.all([
    getDocumentsFromAdminDB<ProductWithId>("products", (ref) =>
      ref.where("creationStage", "==", "done"),
    ),
    getDocumentsFromAdminDB<CategoryWithId>("categories"),
  ]);

  return (
    <>
      <SubpageHeading text="Wystawione produkty" />
      <ProductsDataTable
        data={products || null}
        categories={categories ?? []}
      />
    </>
  );
}
