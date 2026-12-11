import Image from "next/image";
import { notFound } from "next/navigation";
import FormWrapper from "@/components/admin/form/FormWrapper";
import CreateProductsPhotosForm from "@/modules/catalog/components/create-products/CreateProductsPhotosForm";
import PhotosDownloadButton from "@/modules/catalog/components/products/PhotosDownloadButton";
import { ProductWithId } from "@/modules/catalog/schemas";
import { requirePageUser } from "@/server/auth/guards";
import { getDocumentFromAdminDB } from "@/server/firestore";
import { getImageUrl } from "@/server/storage-urls";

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
  await requirePageUser();

  const { id } = await props.params;
  const result = await getDocumentFromAdminDB<ProductWithId>("products", id);
  const { data } = result;
  if (!data) notFound();

  let samplePhotoUrl: string | null = null;
  if (data.samplePhoto) {
    samplePhotoUrl = await getImageUrl(data.samplePhoto);
  }

  return (
    <FormWrapper headingText="Dodaj edytowane zdjęcia do produktu">
      {samplePhotoUrl && (
        <section className="mb-8">
          <Image
            src={samplePhotoUrl}
            alt="Zdjęcie poglądowe"
            width={500}
            height={500}
            className="w-[10rem] aspect-square object-contain bg-primary/15 border-primary border-[0.1rem] border-solid rounded-xs mb-2"
          />
          <p className="font-bold">{data.manufacturerCode}</p>
        </section>
      )}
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
