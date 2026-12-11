import { notFound, redirect } from "next/navigation";
import FormWrapper from "@/components/admin/form/FormWrapper";
import ShortProductInfo from "@/modules/catalog/components/ShortProductInfo";
import { getProduct } from "@/modules/catalog/server/queries";
import EditOfferForm from "@/modules/offers/components/forms/EditOfferForm";
import OfferProductInfo from "@/modules/offers/components/OfferProductInfo";
import {
  getAllegroOfferOptions,
  getOffer,
} from "@/modules/offers/server/queries";
import { requirePageUser } from "@/server/auth/guards";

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
  const actor = await requirePageUser();

  const { id } = await props.params;
  const oldData = await getOffer(actor, id);
  if (!oldData) {
    notFound();
  }
  if (!oldData?.SKU) {
    notFound();
  }

  const productData = oldData.productId
    ? await getProduct(actor, oldData.productId)
    : null;

  const options = await getAllegroOfferOptions(actor).catch(() =>
    redirect("/admin-auth/allegro-connect"),
  );

  return (
    <>
      <FormWrapper headingText="Edytuj ofertę">
        {productData ? (
          <ShortProductInfo product={productData} />
        ) : (
          <OfferProductInfo
            thumbnail={oldData.thumbnail}
            SKU={oldData.SKU}
            signature={oldData.signature}
            className="mb-4"
          />
        )}
        <EditOfferForm oldData={oldData} options={options} />
      </FormWrapper>
    </>
  );
}
