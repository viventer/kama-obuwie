import SubpageHeading from "@/components/admin/SubpageHeading";
import ProductsDataTable from "@/modules/catalog/components/products/ProductsDataTable";
import { listCategories, listProducts } from "@/modules/catalog/server/queries";
import { requirePageUser } from "@/server/auth/guards";

export const revalidate = 0;

export default async function ProductsPage() {
  const actor = await requirePageUser();

  const [products, categories] = await Promise.all([
    listProducts(actor, { stages: ["done"] }),
    listCategories(actor),
  ]);

  return (
    <>
      <SubpageHeading text="Wystawione produkty" />
      <ProductsDataTable data={products} categories={categories} />
    </>
  );
}
