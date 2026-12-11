import CreateProductsPhotosDataTable from "@/components/adminPanel/assortment/create-products/CreateProductsPhotosDataTable";
import SubpageHeading from "@/components/adminPanel/global/SubpageHeading";
import { getDocumentsFromAdminDB } from "@/firebase/getters";
import { ProductWithId } from "@/firebase/schemas/productsSchemas";
import { requirePageUser } from "@/server/auth/guards";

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
