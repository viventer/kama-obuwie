import SubpageHeading from "@/components/adminPanel/global/SubpageHeading";
import CreateProductsNewDataTable from "@/components/adminPanel/assortment/create-products/CreateProductsNewDataTable";
import { ProductWithId } from "@/firebase/schemas/productsSchemas";
import { getDocumentsFromAdminDB } from "@/firebase/getters";
import { requirePageUser } from "@/server-actions/auth/pageUser";

export const revalidate = 0;

export default async function CreateProductsNewPage() {
  await requirePageUser();

  const products = await getDocumentsFromAdminDB<ProductWithId>(
    "products",
    (ref) => ref.where("creationStage", "==", "new")
  );

  return (
    <>
      <SubpageHeading text="Nowe produkty" />
      <CreateProductsNewDataTable data={products || null} />
    </>
  );
}
