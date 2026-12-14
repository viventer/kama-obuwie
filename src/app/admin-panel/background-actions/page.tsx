import SubpageHeading from "@/components/admin/SubpageHeading";
import ActionsView from "@/modules/background-actions/components/list/ActionsView";
import { requirePageUser } from "@/server/auth/guards";

export default async function BackgroundActionsPage() {
  await requirePageUser();
  return (
    <>
      <SubpageHeading text="Akcje w tle" />
      <ActionsView />
    </>
  );
}
