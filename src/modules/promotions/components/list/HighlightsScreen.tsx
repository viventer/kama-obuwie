"use client";

import { useState } from "react";
import ConfirmHighlightsDialog from "@/modules/promotions/components/action/ConfirmHighlightsDialog";
import HighlightStatus from "@/modules/promotions/components/action/HighlightStatus";
import { useHighlightActions } from "@/modules/promotions/components/action/use-highlight-actions";
import { useSelection } from "@/modules/promotions/components/use-selection";
import type { PromotionView } from "@/modules/promotions/schemas";

/** The whole page. It holds the selection and passes it between the list and the confirmation. */
export default function HighlightsScreen({
  view,
  activeOfferIds,
}: {
  view: PromotionView;
  /** Offers busy in background actions when the page was read. */
  activeOfferIds: string[];
}) {
  const { offerStates, markStarted } = useHighlightActions(activeOfferIds);
  const { selected, remove } = useSelection(view, offerStates);
  const [confirming, setConfirming] = useState(false);

  return (
    <>
      <h1 className="text-xl font-medium">Wyróżnienia</h1>
      <HighlightStatus renewals={view.warnings.renewals} />
      <ConfirmHighlightsDialog
        open={confirming}
        onOpenChange={setConfirming}
        selected={selected}
        date={view.date}
        onRemoved={remove}
        onStarted={(offerIds) => {
          markStarted(offerIds);
          remove(offerIds);
        }}
      />
    </>
  );
}
