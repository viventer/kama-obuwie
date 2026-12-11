import { Suspense } from "react";
import MiniLoader from "@/components/admin/MiniLoader";
import CatalogLists from "@/modules/catalog/components/CatalogLists";
import ProductCreateForm from "@/modules/catalog/components/create-products/ProductCreateForm";
import { requirePageUser } from "@/server/auth/guards";

export async function generateMetadata() {
  return {
    title: `Utwórz produkt`,
  };
}

export default async function ProductCreatePage() {
  const actor = await requirePageUser();

  return (
    <Suspense fallback={<MiniLoader />}>
      <CatalogLists actor={actor} need={["shoeColors"]}>
        <ProductCreateForm />
      </CatalogLists>
    </Suspense>
  );
}
