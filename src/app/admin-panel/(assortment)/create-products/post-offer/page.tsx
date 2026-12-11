import SubpageHeading from "@/components/admin/SubpageHeading";
import ProductStageTable from "@/modules/catalog/components/create-products/ProductStageTable";
import { listProducts } from "@/modules/catalog/server/queries";
import { requirePageUser } from "@/server/auth/guards";

export const revalidate = 0;

export default async function CreateProductsNewPage() {
  const actor = await requirePageUser();

  const products = await listProducts(actor, { stages: ["postOffer"] });

  return (
    <>
      <SubpageHeading text="Wystaw oferty" />
      <ProductStageTable data={products} stage="postOffer" />
    </>
  );
}
