import { notFound } from "next/navigation";
import FormWrapper from "@/components/admin/form/FormWrapper";
import CreateProductsPhotosForm from "@/modules/catalog/components/create-products/CreateProductsPhotosForm";
import PhotosDownloadButton from "@/modules/catalog/components/products/PhotosDownloadButton";
import SamplePhoto from "@/modules/catalog/components/SamplePhoto";
import { getProduct } from "@/modules/catalog/server/queries";
import { requirePageUser } from "@/server/auth/guards";

type Props = {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ [key: string]: string | string[] | undefined }>;
};

export async function generateMetadata() {
  return {
    title: `Dodaj edytowane zdjęcia produktu`,
  };
}

export default async function ProductEditPage(props: Props) {
  const actor = await requirePageUser();

  const { id } = await props.params;
  const data = await getProduct(actor, id);
  if (!data) notFound();

  return (
    <FormWrapper headingText="Dodaj edytowane zdjęcia do produktu">
      <SamplePhoto product={data} />
      <PhotosDownloadButton
        productType={data.productType}
        manufacturerCode={data.manufacturerCode}
        productId={data.id}
        imagesType="raw"
        className="mb-8"
      />
      <CreateProductsPhotosForm productData={data} creationStage="photosEdit" />
    </FormWrapper>
  );
}
