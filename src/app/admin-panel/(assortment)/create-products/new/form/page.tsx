import ProductCreateForm from "@/modules/catalog/components/create-products/ProductCreateForm";
import { requirePageUser } from "@/server/auth/guards";

export async function generateMetadata() {
  return {
    title: `Utwórz produkt`,
  };
}

export default async function ProductCreatePage() {
  await requirePageUser();

  return <ProductCreateForm />;
}
