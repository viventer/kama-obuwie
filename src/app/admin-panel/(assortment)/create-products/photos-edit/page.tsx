import SubpageHeading from "@/components/admin/SubpageHeading";
import CreateProductsPhotosDataTable from "@/modules/catalog/components/create-products/CreateProductsPhotosDataTable";
import { listProducts } from "@/modules/catalog/server/queries";
import { requirePageUser } from "@/server/auth/guards";

export const revalidate = 0;

export default async function CreateProductsPhotosPage() {
  const actor = await requirePageUser();

  const products = await listProducts(actor, { stages: ["photosEdit"] });

  return (
    <>
      <SubpageHeading text="Edytuj zdjęcia" />
      <CreateProductsPhotosDataTable
        data={products}
        creationStage="photosEdit"
      />
    </>
  );
}
