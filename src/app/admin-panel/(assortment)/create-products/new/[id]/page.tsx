import { notFound } from "next/navigation";
import ProductCreateForm from "@/modules/catalog/components/create-products/ProductCreateForm";
import { ProductWithId } from "@/modules/catalog/schemas";
import { requirePageUser } from "@/server/auth/guards";
import { getDocumentFromAdminDB } from "@/server/firestore";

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
  await requirePageUser();

  const { id } = await props.params;
  const result = await getDocumentFromAdminDB<ProductWithId>("products", id);
  const { data } = result;
  if (!data) {
    notFound();
  }

  return <ProductCreateForm oldData={data} />;
}
