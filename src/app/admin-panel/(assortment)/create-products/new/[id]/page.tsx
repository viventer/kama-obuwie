import { notFound } from "next/navigation";
import { Suspense } from "react";
import MiniLoader from "@/components/admin/MiniLoader";
import CatalogLists from "@/modules/catalog/components/CatalogLists";
import ProductCreateForm from "@/modules/catalog/components/create-products/ProductCreateForm";
import { getProduct } from "@/modules/catalog/server/queries";
import { requirePageUser } from "@/server/auth/guards";

type Props = {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ [key: string]: string | string[] | undefined }>;
};

export async function generateMetadata() {
  return {
    title: `Edytuj produkt`,
  };
}

export default async function ProductEditPage(props: Props) {
  const actor = await requirePageUser();

  const { id } = await props.params;
  const data = await getProduct(actor, id);
  if (!data) {
    notFound();
  }

  return (
    <Suspense fallback={<MiniLoader />}>
      <CatalogLists actor={actor} need={["shoeColors"]}>
        <ProductCreateForm oldData={data} />
      </CatalogLists>
    </Suspense>
  );
}
