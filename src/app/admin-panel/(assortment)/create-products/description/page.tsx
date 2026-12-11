import SubpageHeading from "@/components/admin/SubpageHeading";
import CreateProductsDescriptionDataTable from "@/modules/catalog/components/create-products/CreateProductsDescriptionDataTable";
import { ProductWithId } from "@/modules/catalog/schemas";
import { requirePageUser } from "@/server/auth/guards";
import { getDocumentsFromAdminDB } from "@/server/firestore";

export const revalidate = 0;

export default async function CreateProductsNewPage() {
  await requirePageUser();

  const products = await getDocumentsFromAdminDB<ProductWithId>(
    "products",
    (ref) => ref.where("creationStage", "==", "description"),
  );

  return (
    <>
      <SubpageHeading text="Utwórz opis" />
      <CreateProductsDescriptionDataTable data={products || null} />
    </>
  );
}
