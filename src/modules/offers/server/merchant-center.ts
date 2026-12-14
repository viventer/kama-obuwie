import "server-only";

import { type Actor, authorize } from "@/server/auth/permissions";
import type { AddOfferToGmc } from "../action-schemas";
import { addOfferToGmc } from "./gmc/sync";
import { getLegacyOffers, requireOffer } from "./queries";
import { patchOffer } from "./store";

/** The title is saved first and stays when Google refuses the offer. */
export async function addToMerchantCenter(
  actor: Actor,
  { offerId, title }: AddOfferToGmc,
): Promise<void> {
  authorize(actor, "panel.access");
  const offer = await requireOffer(offerId);

  const merchantCenterData = { title };
  await patchOffer(offerId, { merchantCenterData });
  await addOfferToGmc({ ...offer, merchantCenterData });
}

export async function resetLegacyMerchantCenterFlags(
  actor: Actor,
): Promise<{ resetCount: number }> {
  authorize(actor, "panel.access");
  const added = (await getLegacyOffers(actor)).filter(
    (offer) => offer.isAddedToMerchantCenter === true,
  );
  await Promise.all(
    added.map((offer) =>
      patchOffer(offer.id, { isAddedToMerchantCenter: false }),
    ),
  );
  return { resetCount: added.length };
}
