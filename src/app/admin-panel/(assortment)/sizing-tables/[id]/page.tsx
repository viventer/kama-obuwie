import { notFound } from "next/navigation";
import SizingTableEditForm from "@/modules/catalog/components/sizing-tables/SizingTableEditForm";
import { SizingTableWithId } from "@/modules/catalog/schemas";
import { requirePageUser } from "@/server/auth/guards";
import { getDocumentFromAdminDB } from "@/server/firestore";

type Props = {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ [key: string]: string | string[] | undefined }>;
};

export async function generateMetadata() {
  return {
    title: `Edytuj tabelę rozmiarów`,
  };
}

export default async function SizingTableEditPage(props: Props) {
  await requirePageUser();

  const { id } = await props.params;
  const result = await getDocumentFromAdminDB<SizingTableWithId>(
    "sizingTables",
    id,
  );
  const { data } = result;
  if (!data) {
    notFound();
  }

  return <SizingTableEditForm oldData={data} />;
}
