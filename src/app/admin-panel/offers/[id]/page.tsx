import { notFound } from "next/navigation";
import ShortProductInfo from "@/components/adminPanel/assortment/ShortProductInfo";
import FormWrapper from "@/components/adminPanel/global/form/FormWrapper";
import EditOfferForm from "@/components/adminPanel/offers/forms/EditOfferForm";
import { isValidUrl } from "@/components/adminPanel/offers/helpers/validation";
import OfferProductInfo from "@/components/adminPanel/offers/OfferProductInfo";
import { getDocumentFromAdminDB } from "@/firebase/getters";
import { OfferWithId } from "@/firebase/schemas/offersSchemas";
import { ProductWithId } from "@/firebase/schemas/productsSchemas";
import { requirePageUser } from "@/server-actions/auth/pageUser";
import { getImageUrl } from "@/server-actions/files/storageUrls";

type Props = {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ [key: string]: string | string[] | undefined }>;
};

export async function generateMetadata() {
  return {
    title: "Edytuj ofertę",
  };
}

export default async function OfferEditPage(props: Props) {
  await requirePageUser();

  const { id } = await props.params;
  const offerResp = await getDocumentFromAdminDB<OfferWithId>("offers", id);
  const { data: oldData } = offerResp;
  if (!oldData) {
    notFound();
  }
  if (!oldData?.SKU) {
    notFound();
  }

  const thumbnailUrl = isValidUrl(oldData.thumbnail)
    ? oldData.thumbnail
    : await getImageUrl(oldData.thumbnail!);

  let productData: ProductWithId | null = null;
  if (oldData.productId) {
    const { data } = await getDocumentFromAdminDB<ProductWithId>(
      "products",
      oldData.productId as string,
    );
    if (data) {
      productData = data;
    }
  }

  return (
    <>
      <FormWrapper headingText="Edytuj ofertę">
        {productData ? (
          <ShortProductInfo product={productData} />
        ) : (
          <OfferProductInfo
            thumbnail={thumbnailUrl!}
            SKU={oldData.SKU}
            signature={oldData.signature}
            className="mb-4"
          />
        )}
        <EditOfferForm oldData={oldData} />
      </FormWrapper>
    </>
  );
}
