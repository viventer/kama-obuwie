import { notFound, redirect } from "next/navigation";
import FormWrapper from "@/components/admin/form/FormWrapper";
import LinkText from "@/components/admin/LinkText";
import { Button } from "@/components/ui/button";
import ShortProductInfo from "@/modules/catalog/components/ShortProductInfo";
import { ProductWithId, SizingTableWithId } from "@/modules/catalog/schemas";
import PostOfferForm from "@/modules/offers/components/forms/PostOfferForm";
import {
  getAllegroOfferOptions,
  getOffer,
} from "@/modules/offers/server/queries";
import { requirePageUser } from "@/server/auth/guards";
import { getDocumentFromAdminDB } from "@/server/firestore";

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
  if (!data) {
    notFound();
  }
  const productId = data.productId as string;
  const productResult = await getDocumentFromAdminDB<ProductWithId>(
    "products",
    productId,
  );
  const productData = productResult.data;
  if (!productData) {
    notFound();
  }

  const { data: sizingTable } = productData.sizingTableId
    ? await getDocumentFromAdminDB<SizingTableWithId>(
        "sizingTables",
        productData.sizingTableId,
      )
    : { data: null };
  const options = await getAllegroOfferOptions(actor).catch(() =>
    redirect("/admin-auth/allegro-connect"),
  );

  return (
    <FormWrapper headingText="Wystaw ofertę">
      <ShortProductInfo product={productData} />
      <Button className="mb-4" asChild>
        <LinkText
          href={`/admin-panel/create-products/product-data/${productId}`}
        >
          Zobacz dane produktu
        </LinkText>
      </Button>
      <PostOfferForm
        oldOfferData={data}
        productData={productData}
        sizes={(sizingTable?.insoleLengths ?? []).map(({ size }) => size)}
        options={options}
      />
    </FormWrapper>
  );
}
