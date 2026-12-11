import { notFound } from "next/navigation";
import SubpageHeading from "@/components/admin/SubpageHeading";
import { getExistingGcpRegistration } from "@/integrations/gmc/auth";
import AddOfferToGMCButton from "@/modules/offers/components/AddOfferToGMCButton";
import ResetLegacyGMCFlagsButton from "@/modules/offers/components/ResetLegacyGMCFlagsButton";
import OffersInGMCDataTable from "@/modules/offers/components/tables/OffersInGMCDataTable";
import { OfferWithId } from "@/modules/offers/schemas";
import { requirePageUser } from "@/server/auth/guards";
import { getDocumentsFromAdminDB } from "@/server/firestore";

export default async function GoogleMerchantCenterPage() {
  await requirePageUser();

  const offers = await getDocumentsFromAdminDB<OfferWithId>("offers");

  if (!offers) {
    return notFound();
  }

  const offersAdded = offers.filter((offer) => offer.isAddedToMerchantCenter);
  const offersNotAdded = offers.filter(
    (offer) => !offer.isAddedToMerchantCenter,
  );

  getExistingGcpRegistration();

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
