import SubpageHeading from "@/components/admin/SubpageHeading";
import CreateProductsPostOfferDataTable from "@/modules/catalog/components/create-products/CreateProductsPostOfferDataTable";
import { listProducts } from "@/modules/catalog/server/queries";
import { requirePageUser } from "@/server/auth/guards";

export const revalidate = 0;

export default async function CreateProductsNewPage() {
  const actor = await requirePageUser();

  const products = await listProducts(actor, { stages: ["postOffer"] });

  return (
    <>
      <SubpageHeading text="Wystaw oferty" />
      <CreateProductsPostOfferDataTable data={products} />
    </>
  );
}
