import { notFound } from "next/navigation";
import FormWrapper from "@/components/admin/form/FormWrapper";
import LinkText from "@/components/admin/LinkText";
import { Button } from "@/components/ui/button";
import { EditProductDescriptionForm } from "@/modules/catalog/components/description/EditProductDescriptionForm";
import { EditedPhotoWithUrl } from "@/modules/catalog/schemas";
import { getProduct } from "@/modules/catalog/server/queries";
import type { Actor } from "@/server/auth/permissions";
import { getImagesUrls } from "@/server/storage-urls";

/** The body of the two pages that edit the description: while the product is created, and after it is on sale. */
export default async function ProductDescriptionPage({
  actor,
  id,
  heading,
  isDone = false,
}: {
  actor: Actor;
  id: string;
  heading: string;
  isDone?: boolean;
}) {
  const data = await getProduct(actor, id);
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
    <FormWrapper headingText={heading}>
      <Button className="mb-4" asChild>
        <LinkText href={`/admin-panel/create-products/product-data/${data.id}`}>
          Zobacz dane produktu
        </LinkText>
      </Button>
      <EditProductDescriptionForm
        oldDescription={data.description}
        oldPhotos={photosWithUrls}
        isDone={isDone}
      />
    </FormWrapper>
  );
}
