"use client";

import { TrashIcon } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useToast } from "@/hooks/useToast";
import { disconnectOfferAction } from "../actions";
import { useRunAction } from "./useRunAction";

export default function DisconnectOffer({
  offerId,
  offerToDisconnectId,
}: {
  offerId: string;
  offerToDisconnectId: string;
}) {
  const { showToast } = useToast();
  const runAction = useRunAction();

  const disconnect = async () => {
    const saved = await runAction(
      disconnectOfferAction({ offerId, otherOfferId: offerToDisconnectId }),
    );
    if (saved) showToast("Oferta została odłączona");
  };

  return (
    <Button variant="ghost" onClick={disconnect}>
      <TrashIcon className="text-destructive size-5" />
    </Button>
  );
}
