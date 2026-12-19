import BundlesScreen from "@/modules/bundles/components/BundlesScreen";
import {
  getBundleAutomationView,
  getBundlesView,
} from "@/modules/bundles/server/queries";
import { requirePageUser } from "@/server/auth/guards";

export default async function BundlesPage() {
  const actor = await requirePageUser();
  // Taken before the read: an action that changes after this moment makes the page read its data again. The texts of
  // the automation say "Dziś" and "Wczoraj" by it, so the server and the browser write the same.
  const readAt = Date.now();
  const [view, automation] = await Promise.all([
    getBundlesView(actor),
    getBundleAutomationView(actor),
  ]);

  return <BundlesScreen view={view} automation={automation} readAt={readAt} />;
}
