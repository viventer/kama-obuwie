import { notFound } from "next/navigation";
import FormWrapper from "@/components/admin/form/FormWrapper";
import LinkText from "@/components/admin/LinkText";
import { Button } from "@/components/ui/button";
import { getImageUrl } from "@/lib/image-url";
import { EditProductDescriptionForm } from "@/modules/catalog/components/description/EditProductDescriptionForm";
import { getProduct } from "@/modules/catalog/server/queries";
import type { Actor } from "@/server/auth/permissions";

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
  if (!data?.editedPhotos) notFound();

  return (
    <FormWrapper headingText={heading}>
      <Button className="mb-4" asChild>
        <LinkText href={`/admin-panel/create-products/product-data/${data.id}`}>
          Zobacz dane produktu
        </LinkText>
      </Button>
      <EditProductDescriptionForm
        oldDescription={data.description}
        oldPhotos={data.editedPhotos.map((photo) => ({
          ...photo,
          url: getImageUrl(photo.filePath),
        }))}
        isDone={isDone}
      />
    </FormWrapper>
  );
}
