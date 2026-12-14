import { Suspense } from "react";
import SubpageHeading from "@/components/admin/SubpageHeading";
import ActionsView from "@/modules/background-actions/components/list/ActionsView";
import { requirePageUser } from "@/server/auth/guards";

export default async function BackgroundActionsPage() {
  await requirePageUser();
  return (
    <>
      <SubpageHeading text="Akcje w tle" />
      {/* The view reads `?action=<id>`, the link from the indicator and from the end-of-action message. */}
      <Suspense>
        <ActionsView />
      </Suspense>
    </>
  );
}
