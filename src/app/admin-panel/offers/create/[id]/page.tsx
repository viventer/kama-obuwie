import { notFound, redirect } from "next/navigation";
import FormWrapper from "@/components/admin/form/FormWrapper";
import LinkText from "@/components/admin/LinkText";
import { Button } from "@/components/ui/button";
import ShortProductInfo from "@/modules/catalog/components/ShortProductInfo";
import { getProduct, getSizingTable } from "@/modules/catalog/server/queries";
import PostOfferForm from "@/modules/offers/components/forms/PostOfferForm";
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
    title: `Wystaw ofertę`,
  };
}

export default async function CreateOfferPage(props: Props) {
  const actor = await requirePageUser();

  const { id } = await props.params;
  const data = await getOffer(actor, id);
  if (!data?.productId) {
    notFound();
  }
  const productData = await getProduct(actor, data.productId);
  if (!productData) {
    notFound();
  }

  const sizingTable = productData.sizingTableId
    ? await getSizingTable(actor, productData.sizingTableId)
    : null;
  const options = await getAllegroOfferOptions(actor).catch(() =>
    redirect("/admin-auth/allegro-connect"),
  );

  return (
    <FormWrapper headingText="Wystaw ofertę">
      <ShortProductInfo product={productData} />
      <Button className="mb-4" asChild>
        <LinkText
          href={`/admin-panel/create-products/product-data/${productData.id}`}
        >
          Zobacz dane produktu
        </LinkText>
      </Button>
      <PostOfferForm
        oldOfferData={data}
        productData={productData}
        sizingTable={
          sizingTable
            ? {
                insoleLengths: sizingTable.insoleLengths,
                allegroId: sizingTable.allegroId,
              }
            : null
        }
        options={options}
      />
    </FormWrapper>
  );
}
