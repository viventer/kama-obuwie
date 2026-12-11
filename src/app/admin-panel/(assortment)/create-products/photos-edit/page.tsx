import SubpageHeading from "@/components/admin/SubpageHeading";
import CreateProductsPhotosDataTable from "@/modules/catalog/components/create-products/CreateProductsPhotosDataTable";
import { ProductWithId } from "@/modules/catalog/schemas";
import { requirePageUser } from "@/server/auth/guards";
import { getDocumentsFromAdminDB } from "@/server/firestore";

export const revalidate = 0;

export default async function CreateProductsPhotosPage() {
  await requirePageUser();

  const products = await getDocumentsFromAdminDB<ProductWithId>(
    "products",
    (ref) => ref.where("creationStage", "==", "photosEdit"),
  );

  return (
    <>
      <SubpageHeading text="Edytuj zdjęcia" />
      <CreateProductsPhotosDataTable
        data={products || null}
        creationStage="photosEdit"
      />
    </>
  );
}
