import CreateProductsPostOfferDataTable from "@/components/adminPanel/assortment/create-products/CreateProductsPostOfferDataTable";
import SubpageHeading from "@/components/adminPanel/global/SubpageHeading";
import { getDocumentsFromAdminDB } from "@/firebase/getters";
import { ProductWithId } from "@/firebase/schemas/productsSchemas";
import { requirePageUser } from "@/server-actions/auth/pageUser";

export const revalidate = 0;

export default async function CreateProductsNewPage() {
  await requirePageUser();

  const products = await getDocumentsFromAdminDB<ProductWithId>(
    "products",
    (ref) => ref.where("creationStage", "==", "postOffer"),
  );

  return (
    <>
      <SubpageHeading text="Wystaw oferty" />
      <CreateProductsPostOfferDataTable data={products || null} />
    </>
  );
}
