import { notFound } from "next/navigation";
import FormWrapper from "@/components/admin/form/FormWrapper";
import EditProductParametersForm from "@/modules/catalog/components/parameters/EditProductParametersForm";
import { ProductWithId } from "@/modules/catalog/schemas";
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
  await requirePageUser();

  const { id } = await props.params;
  const result = await getDocumentFromAdminDB<ProductWithId>("products", id);
  const { data } = result;
  if (!data) {
    notFound();
  }

  return (
    <FormWrapper headingText="Edytuj parametry produktu">
      <EditProductParametersForm oldData={data} />
    </FormWrapper>
  );
}
