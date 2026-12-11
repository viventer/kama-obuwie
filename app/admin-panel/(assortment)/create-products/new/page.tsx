import SubpageHeading from "@/components/adminPanel/global/SubpageHeading";
import CreateProductsNewDataTable from "@/components/adminPanel/assortment/create-products/CreateProductsNewDataTable";
import { ProductWithId } from "@/firebase/schemas/productsSchemas";
import { getDocumentsFromAdminDB } from "@/firebase/getters";

export const revalidate = 0;

export default async function CreateProductsNewPage() {
  const products = await getDocumentsFromAdminDB<ProductWithId>(
    "products",
    (ref) => ref.where("creationStage", "==", "new"),
  );

  return (
    <>
      <SubpageHeading text="Nowe produkty" />
      <CreateProductsNewDataTable data={products || null} />
    </>
  );
}
