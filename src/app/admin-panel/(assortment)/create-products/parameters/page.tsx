import SubpageHeading from "@/components/admin/SubpageHeading";
import CreateProductsParametersDataTable from "@/modules/catalog/components/create-products/CreateProductsParametersDataTable";
import { ProductWithId } from "@/modules/catalog/schemas";
import { requirePageUser } from "@/server/auth/guards";
import { getDocumentsFromAdminDB } from "@/server/firestore";

export const revalidate = 0;

export default async function CreateProductsNewPage() {
  await requirePageUser();

  const products = await getDocumentsFromAdminDB<ProductWithId>(
    "products",
    (ref) => ref.where("creationStage", "==", "parameters"),
  );

  return (
    <>
      <SubpageHeading text="Uzupełnij parametry" />
      <CreateProductsParametersDataTable data={products || null} />
    </>
  );
}
