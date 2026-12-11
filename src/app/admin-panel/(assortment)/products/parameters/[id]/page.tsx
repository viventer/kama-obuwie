import { notFound, redirect } from "next/navigation";
import { Suspense } from "react";
import FormWrapper from "@/components/admin/form/FormWrapper";
import MiniLoader from "@/components/admin/MiniLoader";
import CatalogLists from "@/modules/catalog/components/CatalogLists";
import EditProductParametersForm from "@/modules/catalog/components/parameters/EditProductParametersForm";
import { getCategory, getProduct } from "@/modules/catalog/server/queries";
import { getAllegroResponsibleProducers } from "@/modules/offers/server/queries";
import { requirePageUser } from "@/server/auth/guards";

type Props = {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ [key: string]: string | string[] | undefined }>;
};

export async function generateMetadata() {
  return {
    title: `Edytuj parametry produktu`,
  };
}

export default async function ProductParametersEditPage(props: Props) {
  const actor = await requirePageUser();

  const { id } = await props.params;
  const data = await getProduct(actor, id);
  if (!data) {
    notFound();
  }

  const category = data.categoryId
    ? await getCategory(actor, data.categoryId)
    : null;
  const responsibleProducers = await getAllegroResponsibleProducers(
    actor,
  ).catch(() => redirect("/admin-auth/allegro-connect"));

  return (
    <FormWrapper headingText="Edytuj parametry produktu">
      <Suspense fallback={<MiniLoader />}>
        <CatalogLists
          actor={actor}
          need={["categories", "sizingTables", "shoeColors"]}
        >
          <EditProductParametersForm
            oldData={data}
            initialAllegroCategoryId={category?.allegroCategoryId}
            responsibleProducers={responsibleProducers}
          />
        </CatalogLists>
      </Suspense>
    </FormWrapper>
  );
}
