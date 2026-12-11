import SubpageHeading from "@/components/admin/SubpageHeading";
import CreateProductsNewDataTable from "@/modules/catalog/components/create-products/CreateProductsNewDataTable";
import { listProducts } from "@/modules/catalog/server/queries";
import { requirePageUser } from "@/server/auth/guards";

export const revalidate = 0;

export default async function CreateProductsNewPage() {
  const actor = await requirePageUser();

  const products = await listProducts(actor, { stages: ["new"] });

  return (
    <>
      <SubpageHeading text="Nowe produkty" />
      <CreateProductsNewDataTable data={products} />
    </>
  );
}
