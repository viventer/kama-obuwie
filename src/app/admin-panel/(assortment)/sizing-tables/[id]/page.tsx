import { notFound } from "next/navigation";
import SizingTableEditForm from "@/modules/catalog/components/sizing-tables/SizingTableEditForm";
import { getSizingTable } from "@/modules/catalog/server/queries";
import { requirePageUser } from "@/server/auth/guards";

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
  const actor = await requirePageUser();

  const { id } = await props.params;
  const data = await getSizingTable(actor, id);
  if (!data) {
    notFound();
  }

  return <SizingTableEditForm oldData={data} />;
}
