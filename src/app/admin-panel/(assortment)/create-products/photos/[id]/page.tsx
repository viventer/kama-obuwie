import { notFound } from "next/navigation";
import FormWrapper from "@/components/admin/form/FormWrapper";
import CreateProductsPhotosForm from "@/modules/catalog/components/create-products/CreateProductsPhotosForm";
import SamplePhoto from "@/modules/catalog/components/SamplePhoto";
import { getProduct } from "@/modules/catalog/server/queries";
import { requirePageUser } from "@/server/auth/guards";

type Props = {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ [key: string]: string | string[] | undefined }>;
};

export async function generateMetadata() {
  return {
    title: `Dodaj zdjęcia produktu`,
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
    <FormWrapper headingText="Dodaj zdjęcia do produktu">
      <SamplePhoto product={data} />
      <CreateProductsPhotosForm productData={data} creationStage="photos" />
    </FormWrapper>
  );
}
