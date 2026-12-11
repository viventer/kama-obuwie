import { notFound } from "next/navigation";
import SubpageHeading from "@/components/admin/SubpageHeading";
import AddOfferToGMCButton from "@/modules/offers/components/AddOfferToGMCButton";
import ResetLegacyGMCFlagsButton from "@/modules/offers/components/ResetLegacyGMCFlagsButton";
import OffersInGMCDataTable from "@/modules/offers/components/tables/OffersInGMCDataTable";
import { getOffers } from "@/modules/offers/server/queries";
import { requirePageUser } from "@/server/auth/guards";

export default async function GoogleMerchantCenterPage() {
  const actor = await requirePageUser();

  const offers = await getOffers(actor);

  if (offers.length === 0) {
    return notFound();
  }

  const offersAdded = offers.filter((offer) => offer.isAddedToMerchantCenter);
  const offersNotAdded = offers.filter(
    (offer) => !offer.isAddedToMerchantCenter,
  );

  return (
    <section>
      <SubpageHeading text="Google Merchant Center" />
      <h3 className="text-lg font-medium mb-2">
        Oferty dodane do Google Merchant Center
      </h3>
      <div className="mb-4 flex flex-wrap gap-2">
        <AddOfferToGMCButton offers={offersNotAdded} />
        <ResetLegacyGMCFlagsButton />
      </div>
      <OffersInGMCDataTable data={offersAdded} />
    </section>
  );
}
