import SubpageHeading from "@/components/admin/SubpageHeading";
import CreateProductsDescriptionDataTable from "@/modules/catalog/components/create-products/CreateProductsDescriptionDataTable";
import { listProducts } from "@/modules/catalog/server/queries";
import { requirePageUser } from "@/server/auth/guards";

export const revalidate = 0;

export default async function CreateProductsNewPage() {
  const actor = await requirePageUser();

  const products = await listProducts(actor, { stages: ["description"] });

  return (
    <>
      <SubpageHeading text="Utwórz opis" />
      <CreateProductsDescriptionDataTable data={products} />
    </>
  );
}
