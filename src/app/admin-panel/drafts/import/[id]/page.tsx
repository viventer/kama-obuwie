import { redirect } from "next/navigation";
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
  // Approving the last model or deleting ends the import, also while this page is open.
  if (!data) redirect("/admin-panel/drafts");

  return (
    <>
      <SubpageHeading text="Import" />
      <ImportScreen data={data} />
    </>
  );
}
