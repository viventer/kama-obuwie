import { notFound } from "next/navigation";
import CategoryEditForm from "@/modules/catalog/components/categories/CategoryEditForm";
import { CategoryWithId } from "@/modules/catalog/schemas";
import { requirePageUser } from "@/server/auth/guards";
import { getDocumentFromAdminDB } from "@/server/firestore";

type Props = {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ [key: string]: string | string[] | undefined }>;
};

export async function generateMetadata() {
  return {
    title: `Edytuj kategorię`,
  };
}

export default async function CategoryEditPage(props: Props) {
  await requirePageUser();

  const { id } = await props.params;
  const result = await getDocumentFromAdminDB<CategoryWithId>("categories", id);
  const { data } = result;
  if (!data) {
    notFound();
  }

  return <CategoryEditForm oldData={data} />;
}
