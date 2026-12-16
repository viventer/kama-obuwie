import BundlesScreen from "@/modules/bundles/components/BundlesScreen";
import { getBundlesView } from "@/modules/bundles/server/queries";
import { requirePageUser } from "@/server/auth/guards";

export default async function BundlesPage() {
  const actor = await requirePageUser();
  // Taken before the read: an action that changes after this moment makes the page read its data again.
  const readAt = Date.now();
  const view = await getBundlesView(actor);

  return <BundlesScreen view={view} readAt={readAt} />;
}
