import { notFound } from "next/navigation";
import FormWrapper from "@/components/admin/form/FormWrapper";
import CreateProductsPhotosForm from "@/modules/catalog/components/create-products/CreateProductsPhotosForm";
import PhotosDownloadButton from "@/modules/catalog/components/products/PhotosDownloadButton";
import SamplePhoto from "@/modules/catalog/components/SamplePhoto";
import { getProduct, getSizingTable } from "@/modules/catalog/server/queries";
import { requirePageUser } from "@/server/auth/guards";

type Props = {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ [key: string]: string | string[] | undefined }>;
};

export async function generateMetadata() {
  return {
    title: `Edytuj zdjęcia produktu`,
  };
}

export default async function ProductEditPage(props: Props) {
  const actor = await requirePageUser();

  const { id } = await props.params;
  const data = await getProduct(actor, id);
  if (!data) {
    notFound();
  }

  const sizingTable = data.sizingTableId
    ? await getSizingTable(actor, data.sizingTableId)
    : null;
  if (!sizingTable) {
    notFound();
  }

  return (
    <FormWrapper headingText="Edytuj zdjęcia produktu">
      <SamplePhoto product={data} />
      <PhotosDownloadButton
        productType={data.productType}
        manufacturerCode={data.manufacturerCode}
        productId={data.id}
        imagesType="raw"
      />
      <CreateProductsPhotosForm productData={data} creationStage="done" />
    </FormWrapper>
  );
}
