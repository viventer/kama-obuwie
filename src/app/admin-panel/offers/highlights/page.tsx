import HighlightsScreen from "@/modules/promotions/components/list/HighlightsScreen";
import { HIGHLIGHT_OPERATION_TYPE } from "@/modules/promotions/schemas";
import { getPromotionView } from "@/modules/promotions/server/queries";
import { requirePageUser } from "@/server/auth/guards";
import { getActiveItems } from "@/server/background-actions/service";

export default async function HighlightsPage() {
  const actor = await requirePageUser();
  const [view, activeItems] = await Promise.all([
    getPromotionView(actor),
    getActiveItems(HIGHLIGHT_OPERATION_TYPE),
  ]);

  return (
    <HighlightsScreen view={view} activeOfferIds={Object.keys(activeItems)} />
  );
}
