import SubpageHeading from "@/components/admin/SubpageHeading";
import DraftList from "@/modules/drafts/components/list/DraftList";
import { getDraftList } from "@/modules/drafts/server/queries";
import { requirePageUser } from "@/server/auth/guards";

export default async function DraftsPage() {
  const actor = await requirePageUser();
  const data = await getDraftList(actor);

  return (
    <>
      <SubpageHeading text="Wystawianie" />
      <DraftList data={data} />
    </>
  );
}
