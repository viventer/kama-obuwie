import ProductCreateForm from "@/components/adminPanel/assortment/create-products/ProductCreateForm";
import { requirePageUser } from "@/server-actions/auth/pageUser";

export async function generateMetadata() {
  return {
    title: `Utwórz produkt`,
  };
}

export default async function ProductCreatePage() {
  await requirePageUser();

  return <ProductCreateForm />;
}
