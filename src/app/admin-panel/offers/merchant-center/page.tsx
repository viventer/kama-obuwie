import { notFound } from "next/navigation";
import SubpageHeading from "@/components/adminPanel/global/SubpageHeading";
import AddOfferToGMCButton from "@/components/adminPanel/offers/AddOfferToGMCButton";
import ResetLegacyGMCFlagsButton from "@/components/adminPanel/offers/ResetLegacyGMCFlagsButton";
import OffersInGMCDataTable from "@/components/adminPanel/offers/tables/OffersInGMCDataTable";
import { getDocumentsFromAdminDB } from "@/firebase/getters";
import { OfferWithId } from "@/firebase/schemas/offersSchemas";
import { requirePageUser } from "@/server-actions/auth/pageUser";
import { getExistingGcpRegistration } from "@/server-actions/merchantCenter/auth";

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
