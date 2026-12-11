import { notFound, redirect } from "next/navigation";
import FormWrapper from "@/components/admin/form/FormWrapper";
import EditProductParametersForm from "@/modules/catalog/components/parameters/EditProductParametersForm";
import { CategoryWithId, ProductWithId } from "@/modules/catalog/schemas";
import { getAllegroResponsibleProducers } from "@/modules/offers/server/queries";
import { requirePageUser } from "@/server/auth/guards";
import { getDocumentFromAdminDB } from "@/server/firestore";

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
  const result = await getDocumentFromAdminDB<ProductWithId>("products", id);
  const { data } = result;
  if (!data) {
    notFound();
  }

  const { data: category } = data.categoryId
    ? await getDocumentFromAdminDB<CategoryWithId>(
        "categories",
        data.categoryId,
      )
    : { data: null };
  const responsibleProducers = await getAllegroResponsibleProducers(
    actor,
  ).catch(() => redirect("/admin-auth/allegro-connect"));

  return (
    <FormWrapper headingText="Edytuj parametry produktu">
      <EditProductParametersForm
        oldData={data}
        initialAllegroCategoryId={category?.allegroCategoryId}
        responsibleProducers={responsibleProducers}
      />
    </FormWrapper>
  );
}
