import { notFound } from "next/navigation";
import CategoryEditForm from "@/modules/catalog/components/categories/CategoryEditForm";
import { getCategory } from "@/modules/catalog/server/queries";
import { requirePageUser } from "@/server/auth/guards";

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
  const actor = await requirePageUser();

  const { id } = await props.params;
  const data = await getCategory(actor, id);
  if (!data) {
    notFound();
  }

  return <CategoryEditForm oldData={data} />;
}
