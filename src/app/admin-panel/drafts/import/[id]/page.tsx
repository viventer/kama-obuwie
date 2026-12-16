import { notFound } from "next/navigation";
import SubpageHeading from "@/components/admin/SubpageHeading";
import ImportScreen from "@/modules/drafts/components/import/ImportScreen";
import { getImport } from "@/modules/drafts/server/queries";
import { requirePageUser } from "@/server/auth/guards";

export default async function ImportPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const actor = await requirePageUser();
  const data = await getImport(actor, (await params).id);
  if (!data) notFound();

  return (
    <>
      <SubpageHeading text="Import" />
      <ImportScreen data={data} />
    </>
  );
}
