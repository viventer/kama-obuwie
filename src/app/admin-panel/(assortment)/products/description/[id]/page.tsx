import { notFound } from "next/navigation";
import FormWrapper from "@/components/admin/form/FormWrapper";
import LinkText from "@/components/admin/LinkText";
import { Button } from "@/components/ui/button";
import { EditProductDescriptionForm } from "@/modules/catalog/components/description/EditProductDescriptionForm";
import { EditedPhotoWithUrl, ProductWithId } from "@/modules/catalog/schemas";
import { requirePageUser } from "@/server/auth/guards";
import { getDocumentFromAdminDB } from "@/server/firestore";
import { getImagesUrls } from "@/server/storage-urls";

type Props = {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ [key: string]: string | string[] | undefined }>;
};

export async function generateMetadata() {
  return {
    title: `Edytuj opis produktu`,
  };
}

export default async function ProductEditPage(props: Props) {
  await requirePageUser();

  const { id } = await props.params;
  const result = await getDocumentFromAdminDB<ProductWithId>("products", id);
  const { data } = result;
  const filePaths = data?.editedPhotos?.map((photo) => photo.filePath);
  if (!data || !filePaths || !data.editedPhotos) {
    notFound();
  }

  const urls = await getImagesUrls(filePaths);

  if (!urls) {
    console.error("Failed to fetch image URLs");
    return null;
  }

  const photosWithUrls: EditedPhotoWithUrl[] = data.editedPhotos.map(
    (photo, idx) => ({
      ...photo,
      url: urls[idx],
    }),
  );

  return (
    <FormWrapper headingText="Edytuj opis produktu">
      <Button className="mb-4" asChild>
        <LinkText href={`/admin-panel/create-products/product-data/${data.id}`}>
          Zobacz dane produktu
        </LinkText>
      </Button>
      <EditProductDescriptionForm
        oldDescription={data.description}
        oldPhotos={photosWithUrls}
        productData={data}
        isDone={true}
      />
    </FormWrapper>
  );
}
