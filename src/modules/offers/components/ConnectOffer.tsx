"use client";

import { useState } from "react";
import { useSaveAction } from "@/hooks/useSaveAction";
import { useToast } from "@/hooks/useToast";
import { connectOffersAction } from "../actions";
import { OfferWithId } from "../schemas";
import SelectOfferDialog from "./SelectOfferDialog";

export default function ConnectOffer({
  offerId,
  availableOffers,
}: {
  offerId: string;
  availableOffers: OfferWithId[];
}) {
  const [offerToConnectId, setOfferToConnectId] = useState("");
  const { showToast } = useToast();
  const runAction = useSaveAction();

  const connectOffer = async () => {
    const saved = await runAction(
      connectOffersAction({ offerId, otherOfferId: offerToConnectId }),
    );
    if (saved) showToast("Oferta została połączona", "success");
  };

  return (
    <>
      <SelectOfferDialog
        triggerText="Połącz ofertę"
        title="Połącz ofertę"
        availableOffers={availableOffers}
        setSelectedOfferId={setOfferToConnectId}
        selectedOfferId={offerToConnectId}
        onConfirm={connectOffer}
        actionText="Połącz"
      />
    </>
  );
}
