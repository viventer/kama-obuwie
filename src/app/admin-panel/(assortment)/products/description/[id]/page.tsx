import { notFound } from "next/navigation";
import { EditProductDescriptionForm } from "@/components/adminPanel/assortment/description/EditProductDescriptionForm";
import FormWrapper from "@/components/adminPanel/global/form/FormWrapper";
import LinkText from "@/components/adminPanel/global/LinkText";
import { Button } from "@/components/ui/button";
import { getDocumentFromAdminDB } from "@/firebase/getters";
import {
  EditedPhotoWithUrl,
  ProductWithId,
} from "@/firebase/schemas/productsSchemas";
import { requirePageUser } from "@/server-actions/auth/pageUser";
import { getImagesUrls } from "@/server-actions/files/storageUrls";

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
